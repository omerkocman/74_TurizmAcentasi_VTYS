using System.Data;
using System.Reflection;
using System.Text.Json;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using VTYS.WebAPI.Db;
using VTYS.WebAPI.DTOs;
using VTYS.WebAPI.DTOs.Hotel;
using VTYS.WebAPI.DTOs.User;
using VTYS.WebAPI.Models;
using VTYS.WebAPI.Services;

namespace VTYS.WebAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class HotelController : ControllerBase
    {
        private readonly FilesService _fileService;
        public HotelController(FilesService fileService)
        {
            _fileService = fileService;
        }
        [HttpPost("createhotel")]
        public async Task<IActionResult> Create([FromForm] HotelCreateDto model, CancellationToken cancellationToken)
        {
            
            string sql = @"INSERT INTO Hotels 
                       (Name, Description, StarPoint) 
                       VALUES 
                       (@p_Name, @p_Description, @p_StarPoint)

                        SELECT CAST(SCOPE_IDENTITY() AS INT);
                        ";

            SqlParameter[] parametreler = new SqlParameter[]
            {
                new SqlParameter("@p_Name", model.Name),
                new SqlParameter("@p_Description", model.Description),
                new SqlParameter("@p_StarPoint", model.StarPoint),
            };

            var result = await DbScript.ExecuteScalarAsync(sql, parametreler);

            if (result == null || result == DBNull.Value)
            {
                return BadRequest(ApiResponse<HotelCreateDto>.Fail("Otel veritabanına eklendi ancak ID geri dönmedi! SQL tablonuzda ID sütunu Identity (Otomatik Artan) olarak ayarlanmamış olabilir."));
            }

            int newHotelId = Convert.ToInt32(result);

            if (model.Images != null && model.Images.Count > 0)
            {
                var paths = await _fileService.UploadMultiple(model.Images, cancellationToken);
                if (paths == null)
                {
                    return BadRequest(ApiResponse<HotelCreateDto>.Fail("Otel resimleri yüklenemedi. Desteklenen dosya türleri: jpg, jpeg, png, pdf."));
                }

                foreach (var path in paths)
                {
                    string sqlCom = @"INSERT INTO HotelImages 
                       (Path, HotelId) 
                       VALUES 
                       (@p_Path, @p_HotelId)";

                    SqlParameter[] parameters = new SqlParameter[]
                    {
                        new SqlParameter("@p_Path", path),
                        new SqlParameter("@p_HotelId",newHotelId),
                    };
                    await DbScript.ExecuteCommandAsync(sqlCom, parameters);

                }
            }

            if (newHotelId > 0)
            {
                var response = ApiResponse<HotelCreateDto>.Success(model, "başarılı şekilde eklendi");
                return Ok(response);
            }
            else
            {
                var response = ApiResponse<HotelCreateDto>.Fail("ekleyemedik kralinyo");

                return BadRequest(response);
            }

        }
        [Authorize]
        [HttpDelete("deleteHotel/{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                string hotelExistsSql = "SELECT Id FROM Hotels WHERE Id = @p_Id";
                var hotelExists = await DbScript.ExecuteScalarAsync(hotelExistsSql, new SqlParameter[]
                {
                    new SqlParameter("@p_Id", id)
                });

                if (hotelExists == null || hotelExists == DBNull.Value)
                {
                    var notFoundResponse = ApiResponse<bool>.Fail("Silinmek istenen otel bulunamadı.");
                    return NotFound(notFoundResponse);
                }

                string selectHotelImagesSql = "SELECT Path FROM HotelImages WHERE HotelId = @p_HotelId";
                SqlParameter[] selectHotelImageParams = new SqlParameter[]
                {
                    new SqlParameter("@p_HotelId", id)
                };

                DataTable hotelImagePaths = await DbScript.ExecuteQueryAsync(selectHotelImagesSql, selectHotelImageParams);

                string selectRoomImagesSql = @"
                    SELECT ri.Path
                    FROM RoomImages ri
                    INNER JOIN HotelRoomInventory hri ON ri.RoomId = hri.Room_Id
                    WHERE hri.Hotel_Id = @p_HotelId";
                SqlParameter[] selectRoomImageParams = new SqlParameter[]
                {
                    new SqlParameter("@p_HotelId", id)
                };

                DataTable roomImagePaths = await DbScript.ExecuteQueryAsync(selectRoomImagesSql, selectRoomImageParams);

                string deleteSql = @"
                    BEGIN TRY
                        BEGIN TRANSACTION;

                        DECLARE @RoomIds TABLE (Id INT PRIMARY KEY);

                        INSERT INTO @RoomIds (Id)
                        SELECT DISTINCT Room_Id
                        FROM HotelRoomInventory
                        WHERE Hotel_Id = @p_Id;

                        DELETE ru
                        FROM ReservationUsers ru
                        INNER JOIN RoomReservations rr ON ru.Reservation_Id = rr.Id
                        INNER JOIN @RoomIds r ON rr.RoomId = r.Id;

                        DELETE rr
                        FROM RoomReservations rr
                        INNER JOIN @RoomIds r ON rr.RoomId = r.Id;

                        DELETE c
                        FROM Comments c
                        INNER JOIN @RoomIds r ON c.RoomId = r.Id;

                        DELETE rc
                        FROM RoomComments rc
                        INNER JOIN @RoomIds r ON rc.Room_Id = r.Id;

                        DELETE rp
                        FROM RoomProperties rp
                        INNER JOIN @RoomIds r ON rp.RoomId = r.Id;

                        DELETE ri
                        FROM RoomImages ri
                        INNER JOIN @RoomIds r ON ri.RoomId = r.Id;

                        DELETE FROM HotelRoomInventory
                        WHERE Hotel_Id = @p_Id OR Room_Id IN (SELECT Id FROM @RoomIds);

                        DELETE FROM Rooms
                        WHERE Id IN (SELECT Id FROM @RoomIds);

                        DELETE FROM HotelImages
                        WHERE HotelId = @p_Id;

                        DELETE FROM Hotels
                        WHERE Id = @p_Id;

                        COMMIT TRANSACTION;
                    END TRY
                    BEGIN CATCH
                        IF @@TRANCOUNT > 0
                            ROLLBACK TRANSACTION;
                        THROW;
                    END CATCH";
                SqlParameter[] deleteParams = new SqlParameter[]
                {
                    new SqlParameter("@p_Id", id)
                };

                await DbScript.ExecuteCommandAsync(deleteSql, deleteParams);

                await DeleteFilePaths(hotelImagePaths);
                await DeleteFilePaths(roomImagePaths);

                var successResponse = ApiResponse<bool>.Success(true, "Otel ve otele bağlı odalar başarıyla silindi!");
                return Ok(successResponse);
            }
            catch (Exception ex)
            {
                var errorResponse = ApiResponse<bool>.Fail($"Silme işlemi sırasında hata oluştu: {ex.Message}");
                return StatusCode(500, errorResponse);
            }
        }

        private async Task DeleteFilePaths(DataTable paths)
        {
            if (paths == null || paths.Rows.Count == 0)
            {
                return;
            }

            foreach (DataRow path in paths.Rows)
            {
                if (path == null || path["Path"] == DBNull.Value)
                {
                    continue;
                }

                bool deleted = await _fileService.DeleteSingle((string)path["Path"]);

                if (!deleted)
                {
                    Console.WriteLine("silerken hata oluştu kral");
                }
            }
        }
        [HttpGet("getall")]
        public async Task<IActionResult> GetAllHotels()
        {
            Console.WriteLine("bu çalıştı");
            string query = @"SELECT 
                h.Id, 
                h.Name, 
                h.StarPoint,
                h.Description,
                (SELECT Path FROM HotelImages i WHERE i.HotelId = h.Id FOR JSON PATH) AS Images
            FROM Hotels h";

            DataTable dt = await DbScript.ExecuteQueryAsync(query);

            if (dt != null && dt.Rows.Count > 0)
            {
                // Geriye döneceğimiz oteller listesi
                var hotelList = new List<HotelModel>();

                foreach (DataRow row in dt.Rows)
                {
                    var hotel = new HotelModel
                    {
                        Id = Convert.ToInt32(row["Id"]),
                        Name = row["Name"].ToString(),
                        StarPoint = row["StarPoint"] != DBNull.Value ? Convert.ToInt32(row["StarPoint"]) : 0,
                        Images = new List<string>(),
                        Description = row["Description"] != DBNull.Value ? row["Description"].ToString() : ""
                    };

                    if (row["Images"] != DBNull.Value)
                    {
                        string jsonString = row["Images"].ToString();

                        using (JsonDocument doc = JsonDocument.Parse(jsonString))
                        {
                            foreach (JsonElement element in doc.RootElement.EnumerateArray())
                            {
                                string resimYolu = element.GetProperty("Path").GetString();
                                hotel.Images.Add(resimYolu);
                            }
                        }
                    }

                    hotelList.Add(hotel);
                }

                return Ok(ApiResponse<List<HotelModel>>.Success(hotelList, "Oteller başarıyla getirildi."));
            }

            return Ok(ApiResponse<List<HotelModel>>.Success(new List<HotelModel>(), "Sistemde hiç otel bulunmuyor."));
        }
        [HttpGet("getbyid/{id}")]
        public async Task<IActionResult> GetById(string id)
        {
            string query = @"SELECT 
            h.Id, 
            h.Name, 
            h.StarPoint,
            (SELECT Path FROM HotelImages i WHERE i.HotelId = h.Id FOR JSON PATH) AS Images
        FROM Hotels h 
        WHERE h.Id = @p_Id";

            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@p_Id", id)
            };
            DataTable dt = await DbScript.ExecuteQueryAsync(query,parameters);

            if (dt != null && dt.Rows.Count > 0)
            {

                foreach (DataRow row in dt.Rows)
                {
                    var hotel = new HotelModel
                    {
                        Id = Convert.ToInt32(row["Id"]),
                        Name = row["Name"].ToString(),
                        StarPoint = row["StarPoint"] != DBNull.Value ? Convert.ToInt32(row["StarPoint"]) : 0,
                        Images = new List<string>() 
                    };

                    if (row["Images"] != DBNull.Value)
                    {
                        string jsonString = row["Images"].ToString();

                        using (JsonDocument doc = JsonDocument.Parse(jsonString))
                        {
                            foreach (JsonElement element in doc.RootElement.EnumerateArray())
                            {
                                string resimYolu = element.GetProperty("Path").GetString();
                                hotel.Images.Add(resimYolu);
                            }
                        }
                    }

                    
                    return Ok(ApiResponse<HotelModel>.Success(hotel, "Oteller başarıyla getirildi."));
                }

                
                
            }

            return NotFound(ApiResponse<List<HotelCreateDto>>.Fail("Sistemde hiç otel bulunamadı."));
        }
        [HttpGet("Hoteldetail/{hotelId}")]
        public async Task<IActionResult> GetHotelDetailWithRooms(int hotelId)
        {
            if (hotelId <= 0)
            {
                return BadRequest(ApiResponse<HotelDetailWithRoomsDto>.Fail("Geçerli bir otel ID'si giriniz."));
            }

            try
            {
                string sql = @"SELECT HotelId, HotelName, HotelDescription, HotelStarPoint, 
                              RoomId, RoomName, RoomDescription, RoomDailyPrice, 
                              RoomPeopleCount, RoomCount 
                       FROM HotelGetId 
                       WHERE HotelId = @pHotelId";

                var dataTable = await DbScript.ExecuteQueryAsync(sql, new SqlParameter[] { new SqlParameter("@pHotelId", hotelId) });

                if (dataTable == null || dataTable.Rows.Count == 0)
                {
                    return NotFound(ApiResponse<HotelDetailWithRoomsDto>.Fail("Aradığınız otel sistemde bulunamadı."));
                }

                var firstRow = dataTable.Rows[0];
                HotelDetailWithRoomsDto hotelDetail = new HotelDetailWithRoomsDto
                {
                    HotelId = Convert.ToInt32(firstRow["HotelId"]),
                    HotelName = firstRow["HotelName"].ToString(),
                    HotelDescription = firstRow["HotelDescription"] != DBNull.Value ? firstRow["HotelDescription"].ToString() : "",
                    HotelStarPoint = Convert.ToInt32(firstRow["HotelStarPoint"])
                };

                string hotelImagesSql = "SELECT Path FROM HotelImages WHERE HotelId = @pHotelId";
                var hotelImagesTable = await DbScript.ExecuteQueryAsync(hotelImagesSql, new SqlParameter[] { new SqlParameter("@pHotelId", hotelId) });

                if (hotelImagesTable != null && hotelImagesTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in hotelImagesTable.Rows)
                    {
                        string fullPath = $"{Request.Scheme}://{Request.Host}/uploads/{row["Path"].ToString().TrimStart('/')}";
                        hotelDetail.HotelImageUrls.Add(fullPath);
                    }
                }

                foreach (System.Data.DataRow row in dataTable.Rows)
                {
                    
                    if (row["RoomId"] != DBNull.Value)
                    {
                        hotelDetail.Rooms.Add(new HotelRoomDto
                        {
                            RoomId = Convert.ToInt32(row["RoomId"]),
                            RoomName = row["RoomName"] != DBNull.Value ? row["RoomName"].ToString() : "",
                            RoomDescription = row["RoomDescription"] != DBNull.Value ? row["RoomDescription"].ToString() : "",
                            RoomDailyPrice = Convert.ToDecimal(row["RoomDailyPrice"]),
                            RoomPeopleCount = Convert.ToInt32(row["RoomPeopleCount"]),
                            RoomCount = Convert.ToInt32(row["RoomCount"])
                        });
                    }
                }

                return Ok(ApiResponse<HotelDetailWithRoomsDto>.Success(hotelDetail, "Otel bilgileri başarıyla listelendi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<HotelDetailWithRoomsDto>.Fail($"Otel detayları getirilirken hata oluştu: {ex.Message}"));
            }
        }

    }
}
