using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using VTYS.WebAPI.Db;
using VTYS.WebAPI.DTOs;
using Microsoft.Data.SqlClient;


namespace VTYS.WebAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class ReservationController : ControllerBase
    {
        [HttpPost("create")]
        [Authorize] 
        public async Task<IActionResult> Create([FromBody] CreateReservationDto model)
        {
            if (model.RoomId <= 0)
            {
                return BadRequest(ApiResponse<string>.Fail("Geçerli bir oda seçmelisiniz."));
            }


            

            if (model.EndDate.Date <= model.StartDate.Date)
            {
                return BadRequest(ApiResponse<string>.Fail("Çıkış tarihi, giriş tarihinden en az 1 gün sonra olmalıdır!"));
            }

            if ((model.EndDate.Date - model.StartDate.Date).TotalDays > 30)
            {
                return BadRequest(ApiResponse<string>.Fail("Tek seferde en fazla 30 günlük rezervasyon yapabilirsiniz!"));
            }

            
            DateTime bugun = DateTime.Today;
            if ((model.StartDate.Date - bugun).TotalDays > 365)
            {
                return BadRequest(ApiResponse<string>.Fail("En fazla 1 yıl sonrasına rezervasyon yapabilirsiniz!"));
            }
            if (model.StartDate.Date < bugun)
            {
                return BadRequest(ApiResponse<string>.Fail("Geçmiş bir tarihe rezervasyon yapılamaz!"));
            }

            if (model.EndDate.Date <= model.StartDate.Date)
            {
                return BadRequest(ApiResponse<string>.Fail("Çıkış tarihi, giriş tarihinden en az 1 gün sonra olmalıdır!"));
            }
            string checkRoomSql = "SELECT Id FROM Rooms WHERE Id = @checkRoomId";
            SqlParameter[] checkRoomParams = new SqlParameter[]
            {
                new SqlParameter("@checkRoomId", model.RoomId)
            };

            var roomExists = await DbScript.ExecuteScalarAsync(checkRoomSql, checkRoomParams);

            if (roomExists == null)
            {
                return NotFound(ApiResponse<string>.Fail("Rezervasyon yapmak istediğiniz oda sistemde bulunamadı veya yayından kaldırılmış!"));
            }

            var tokenUserIdString = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                                 ?? User.FindFirst("sub")?.Value
                                 ?? User.FindFirst("id")?.Value;

            if (string.IsNullOrEmpty(tokenUserIdString))
            {
                return Unauthorized(ApiResponse<string>.Fail("Geçerli bir oturum bulunamadı. Lütfen tekrar giriş yapın."));
            }

            int userId = Convert.ToInt32(tokenUserIdString);

            string musaitlikSql = @"
                SELECT 
                    (SELECT [Count] FROM Rooms WHERE Id = @pRoomId) 
                    - 
                    (SELECT COUNT(Id) 
                     FROM RoomReservations 
                     WHERE RoomId = @pRoomId 
                       AND StartDate < @pEndDate 
                       AND EndDate > @pStartDate)";

            SqlParameter[] musaitlikParams = new SqlParameter[]
            {
                new SqlParameter("@pRoomId", model.RoomId),
                new SqlParameter("@pStartDate", model.StartDate),
                new SqlParameter("@pEndDate", model.EndDate)
            };

            try
            {
                var availableCountObj = await DbScript.ExecuteScalarAsync(musaitlikSql, musaitlikParams);

                if (availableCountObj == null || availableCountObj == DBNull.Value)
                {
                    return NotFound(ApiResponse<string>.Fail("Rezervasyon yapılmak istenen oda veritabanında bulunamadı."));
                }

                int availableCount = Convert.ToInt32(availableCountObj);

                if (availableCount <= 0)
                {
                    return BadRequest(ApiResponse<string>.Fail("Maalesef seçtiğiniz tarihlerde bu oda tipi tamamen doludur. Lütfen farklı tarihler seçin."));
                }

                string transactionSql = @"
                    BEGIN TRY
                        BEGIN TRANSACTION;

                        DECLARE @RoomCount INT;
                        DECLARE @ReservedCount INT;
                        
                        SELECT @RoomCount = [Count]
                        FROM Rooms WITH (UPDLOCK, HOLDLOCK)
                        WHERE Id = @pRoomId;

                        IF @RoomCount IS NULL
                        BEGIN
                            THROW 51000, 'Rezervasyon yapmak istediğiniz oda sistemde bulunamadı.', 1;
                        END

                        SELECT @ReservedCount = COUNT(Id)
                        FROM RoomReservations WITH (UPDLOCK, HOLDLOCK)
                        WHERE RoomId = @pRoomId
                          AND StartDate < @pEndDate
                          AND EndDate > @pStartDate;

                        IF (@RoomCount - @ReservedCount) <= 0
                        BEGIN
                            THROW 51001, 'Maalesef seçtiğiniz tarihlerde bu oda tipi tamamen doludur. Lütfen farklı tarihler seçin.', 1;
                        END
                        
                        -- 1. Rezervasyonu oluştur ve oluşan yeni ID'yi değişkene al
                        DECLARE @NewReservationId INT;
                        
                        INSERT INTO RoomReservations (StartDate, EndDate, RoomId) 
                        VALUES (@pStartDate, @pEndDate, @pRoomId);
                        
                        SET @NewReservationId = SCOPE_IDENTITY();
                        
                        -- 2. Yakalanan ID ve UserId ile ara tabloya kaydı at
                        INSERT INTO ReservationUsers (Reservation_Id, User_Id)
                        VALUES (@NewReservationId, @pUserId);
                        
                        -- Her şey başarılıysa veritabanına onayla
                        COMMIT TRANSACTION;
                    END TRY
                    BEGIN CATCH
                        -- Hata olursa hiçbirini kaydetme, işlemi geri al!
                        ROLLBACK TRANSACTION;
                        THROW; -- Hatayı C# tarafına fırlat ki catch bloğumuz yakalasın
                    END CATCH";

                SqlParameter[] transactionParams = new SqlParameter[]
                {
                    new SqlParameter("@pStartDate", model.StartDate),
                    new SqlParameter("@pEndDate", model.EndDate),
                    new SqlParameter("@pRoomId", model.RoomId),
                    new SqlParameter("@pUserId", userId)
                };

                int etkilenenSatir = await DbScript.ExecuteCommandAsync(transactionSql, transactionParams);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<CreateReservationDto>.Success(model, "Rezervasyon başarıyla oluşturuldu! İyi tatiller."));
                }
                else
                {
                    return BadRequest(ApiResponse<string>.Fail("Rezervasyon işlemi sırasında bilinmeyen bir sorun oluştu."));
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<string>.Fail($"Kritik Rezervasyon Hatası: {ex.Message}"));
            }
        }
        [HttpGet("my-reservations")]
        [Authorize] // Sadece giriş yapmış kullanıcılar kendi rezervasyonlarını görebilir
        public async Task<IActionResult> GetMyReservations()
        {
            var tokenUserIdString = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                                 ?? User.FindFirst("sub")?.Value
                                 ?? User.FindFirst("id")?.Value;

            if (string.IsNullOrEmpty(tokenUserIdString))
            {
                return Unauthorized(ApiResponse<List<ReservationListDto>>.Fail("Geçerli bir oturum bulunamadı."));
            }

            int userId = Convert.ToInt32(tokenUserIdString);

            string sql = @"
        SELECT 
            rr.Id AS ReservationId,
            rr.StartDate,
            rr.EndDate,
            r.Id AS RoomId,
            r.Name AS RoomName,
            r.DailyPrice,
            DATEDIFF(day, rr.StartDate, rr.EndDate) AS TotalDays,
            (DATEDIFF(day, rr.StartDate, rr.EndDate) * r.DailyPrice) AS TotalPrice
        FROM RoomReservations rr
        INNER JOIN ReservationUsers ru ON rr.Id = ru.Reservation_Id
        INNER JOIN Rooms r ON rr.RoomId = r.Id
        WHERE ru.User_Id = @pUserId
        ORDER BY rr.StartDate DESC";

            SqlParameter[] parameters = new SqlParameter[]
            {
        new SqlParameter("@pUserId", userId)
            };

            try
            {
                var dataTable = await DbScript.ExecuteQueryAsync(sql, parameters);

                List<ReservationListDto> reservationList = new List<ReservationListDto>();

                if (dataTable != null && dataTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in dataTable.Rows)
                    {
                        reservationList.Add(new ReservationListDto
                        {
                            ReservationId = Convert.ToInt32(row["ReservationId"]),
                            StartDate = Convert.ToDateTime(row["StartDate"]),
                            EndDate = Convert.ToDateTime(row["EndDate"]),
                            RoomId = Convert.ToInt32(row["RoomId"]),
                            RoomName = row["RoomName"].ToString(),
                            DailyPrice = Convert.ToDecimal(row["DailyPrice"]),
                            TotalDays = Convert.ToInt32(row["TotalDays"]),
                            TotalPrice = Convert.ToDecimal(row["TotalPrice"])
                        });
                    }
                }

                return Ok(ApiResponse<List<ReservationListDto>>.Success(reservationList, "Rezervasyon geçmişiniz başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<ReservationListDto>>.Fail($"Rezervasyonlar listelenirken hata oluştu: {ex.Message}"));
            }
        }

        [HttpGet("getall")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> GetAllReservations()
        {
            string sql = @"
        SELECT 
            rr.Id AS ReservationId,
            rr.StartDate,
            rr.EndDate,
            r.Id AS RoomId,
            r.Name AS RoomName,
            r.DailyPrice,
            DATEDIFF(day, rr.StartDate, rr.EndDate) AS TotalDays,
            (DATEDIFF(day, rr.StartDate, rr.EndDate) * r.DailyPrice) AS TotalPrice
        FROM RoomReservations rr
        INNER JOIN Rooms r ON rr.RoomId = r.Id
        ORDER BY rr.StartDate DESC";

            try
            {
                var dataTable = await DbScript.ExecuteQueryAsync(sql);
                List<ReservationListDto> reservationList = new List<ReservationListDto>();

                if (dataTable != null && dataTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in dataTable.Rows)
                    {
                        reservationList.Add(new ReservationListDto
                        {
                            ReservationId = Convert.ToInt32(row["ReservationId"]),
                            StartDate = Convert.ToDateTime(row["StartDate"]),
                            EndDate = Convert.ToDateTime(row["EndDate"]),
                            RoomId = Convert.ToInt32(row["RoomId"]),
                            RoomName = row["RoomName"].ToString(),
                            DailyPrice = Convert.ToDecimal(row["DailyPrice"]),
                            TotalDays = Convert.ToInt32(row["TotalDays"]),
                            TotalPrice = Convert.ToDecimal(row["TotalPrice"])
                        });
                    }
                }

                return Ok(ApiResponse<List<ReservationListDto>>.Success(reservationList, "Rezervasyonlar başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<ReservationListDto>>.Fail($"Rezervasyonlar listelenirken hata oluştu: {ex.Message}"));
            }
        }
        [HttpDelete("cancel/{reservationId}")]
        [Authorize]
        public async Task<IActionResult> CancelReservation(int reservationId) 
        {
            try
            {
                var currentUserIdStr = User.FindFirst(ClaimTypes.NameIdentifier)?.Value;

                if (string.IsNullOrEmpty(currentUserIdStr))
                {
                    return Unauthorized(ApiResponse<string>.Fail("Geçersiz token. Lütfen tekrar giriş yapın."));
                }

                int currentUserId = Convert.ToInt32(currentUserIdStr);

                string spSql = "EXEC sp_GuvenliRezervasyonIptali @ReservationId, @UserId";

                SqlParameter[] parametreler = new SqlParameter[]
                {
                    new SqlParameter("@ReservationId", reservationId), 
                    new SqlParameter("@UserId", currentUserId)         
                };

                int etkilenenSatir = await DbScript.ExecuteCommandAsync(spSql, parametreler);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<string>.Success(null, "Rezervasyonunuz başarıyla iptal edildi ve oda boşa çıkarıldı."));
                }

                return BadRequest(ApiResponse<string>.Fail("İptal edilecek rezervasyon bulunamadı."));
            }
            catch (Exception ex)
            {
                
                return BadRequest(ApiResponse<string>.Fail(ex.Message));
            }
        }
    }
}
