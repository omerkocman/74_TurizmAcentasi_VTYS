using System.Data;
using System.Xml.Linq;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using VTYS.WebAPI.Db;
using VTYS.WebAPI.DTOs;
using VTYS.WebAPI.DTOs.Hotel;
using VTYS.WebAPI.Services;

namespace VTYS.WebAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class RoomController : ControllerBase
    {
        private readonly FilesService _fileService;
        public RoomController(FilesService fileService)
        {
            _fileService = fileService;
        }
        [HttpPost("createroom")]
        public async Task<IActionResult> Create([FromForm] RoomCreateDto model, CancellationToken cancellationToken)
        {

            int ChangeRows = 0;
            if (model==null||model.HotelId==null)
            {
                return BadRequest(ApiResponse<HotelCreateDto>.Fail("Otel oluşturulurken model de bir hata var eksik yada yanlış"));
            }

            string isHotelHaveSql = @"Select Id From Hotels Where Id= @pHotelId";
            SqlParameter[] prm = new SqlParameter[]
            {
                new SqlParameter("@pHotelId",model.HotelId),
            };
            var isHotelHave = await DbScript.ExecuteQueryAsync(isHotelHaveSql, prm);

            if (isHotelHave==null || isHotelHave.Rows.Count == 0)
            {
                return BadRequest(ApiResponse<RoomCreateDto>.Fail("Otel Bulunamadı"));
            }

            string sql = @"INSERT INTO Rooms 
               (Name, DailyPrice, PeopleCount, Count, Description) 
               VALUES 
               (@p_Name, @p_DailyPrice, @p_PeopleCount, @pCount, @pDescription);

               SELECT CAST(SCOPE_IDENTITY() AS INT);";

            SqlParameter[] parametreler = new SqlParameter[]
            {
                new SqlParameter("@p_Name", model.Name ?? (object)DBNull.Value),
    
                new SqlParameter("@p_DailyPrice", model.DailyPrice), 
    
                new SqlParameter("@p_PeopleCount", model.PeopleCount),

                new SqlParameter("@pCount", model.Count),
    
                new SqlParameter("@pDescription", model.Description ?? (object)DBNull.Value)
            };

            var result = await DbScript.ExecuteScalarAsync(sql, parametreler);

            if (result == null || result == DBNull.Value)
            {
                return BadRequest(ApiResponse<HotelCreateDto>.Fail("Oda veritabanına eklendi ancak ID geri dönmedi! SQL tablonuzda ID sütunu Identity (Otomatik Artan) olarak ayarlanmamış olabilir."));
            }

            int newRoomId = Convert.ToInt32(result);

            string sqlquery = @"INSERT INTO HotelRoomInventory 
                       (Room_Id, Hotel_Id) 
                       VALUES 
                        (@pRoom_Id, @pHotel_Id) 

                        ";

            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@pRoom_Id", newRoomId),
                new SqlParameter("@pHotel_Id", model.HotelId),

            };
            var paths = await _fileService.UploadMultiple(model.Images, cancellationToken);
            if (paths != null)
            {
                foreach (var path in paths)
                {
                    string sqlCom = @"INSERT INTO RoomImages 
                       (Path, RoomId) 
                       VALUES 
                       (@p_Path, @p_RoomId)";

                    SqlParameter[] prms = new SqlParameter[]
                    {
                        new SqlParameter("@p_Path", path),
                        new SqlParameter("@p_RoomId",newRoomId),
                    };
                    ChangeRows = await DbScript.ExecuteCommandAsync(sqlCom, prms);

                }
            }

            var result2 = await DbScript.ExecuteCommandAsync(sqlquery, parameters);




            if (newRoomId > 0 &&result2>0 )
            {
                var response = ApiResponse<RoomCreateDto>.Success(model, "başarılı şekilde eklendi");
                return Ok(response);
            }
            else
            {
                var response = ApiResponse<HotelCreateDto>.Fail("ekleyemedik kralinyo");

                return BadRequest(response);
            }

        }
        [HttpPost("createroomprop")]
        public async Task<IActionResult> CreateRoomProp([FromBody] RoomPropCreateDto model)
        {
            string sql = @"INSERT INTO Properties 
               (Name) 
               VALUES 
               (@p_Name);";

            SqlParameter[] sqlparams = {
                new SqlParameter("@p_Name",model.Name)

            };
            int result = await DbScript.ExecuteCommandAsync(sql, sqlparams);

            if (result > 0)
            {
                var response = ApiResponse<RoomPropCreateDto>.Success(model, "başarılı şekilde eklendi");
                return Ok(response);
            }

            return BadRequest(ApiResponse<RoomPropCreateDto>.Fail("property i oluştururken bir sounla karşılaşıldı"));
        }

        [HttpGet("properties")]
        public async Task<IActionResult> GetProperties()
        {
            try
            {
                string sql = "SELECT Id, Name FROM Properties ORDER BY Name";
                DataTable table = await DbScript.ExecuteQueryAsync(sql);

                var properties = new List<PropertyDto>();
                foreach (DataRow row in table.Rows)
                {
                    properties.Add(new PropertyDto
                    {
                        Id = Convert.ToInt32(row["Id"]),
                        Name = row["Name"].ToString()
                    });
                }

                return Ok(ApiResponse<List<PropertyDto>>.Success(properties, "Özellikler başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<PropertyDto>>.Fail($"Özellikler listelenirken hata: {ex.Message}"));
            }
        }

        [HttpDelete("deleteRoom/{id}")]
        public async Task<IActionResult> Delete(int id)
        {
            try
            {
                string selectImagesSql = "SELECT Path FROM RoomImages WHERE RoomId = @p_RoomId";
                SqlParameter[] selectParams = new SqlParameter[]
                {
                new SqlParameter("@p_RoomId", id)
                };

                DataTable imagesPaths = await DbScript.ExecuteQueryAsync(selectImagesSql, selectParams);
                if (imagesPaths != null && imagesPaths.Rows.Count > 0)
                {

                    foreach (DataRow path in imagesPaths.Rows)
                    {
                        if (path != null)
                        {
                            bool deger = await _fileService.DeleteSingle((string)path["Path"]);

                            if (!deger)
                            {
                                Console.WriteLine("silerken hata oluştu kral");
                            }
                        }
                    }
                }

                string deleteSql = "DELETE FROM Rooms WHERE Id = @p_Id";
                SqlParameter[] deleteParams = new SqlParameter[]
                {
                new SqlParameter("@p_Id", id)
                };

                int etkilenenSatir = await DbScript.ExecuteCommandAsync(deleteSql, deleteParams);

                if (etkilenenSatir > 0)
                {
                    var response = ApiResponse<bool>.Success(true, "Oda başarıyla silindi!");
                    return Ok(response);
                }
                else
                {
                    var response = ApiResponse<bool>.Fail("Silinmek istenen Oda bulunamadı.");
                    return NotFound(response);
                }
            }
            catch (Exception ex)
            {
                var response = ApiResponse<bool>.Fail($"Silme işlemi sırasında hata oluştu: {ex.Message}");
                return StatusCode(500, response);
            }
        }

        [HttpGet("getall")]
        public async Task<IActionResult> GetAllRooms()
        {
            try
            {
                var rooms = await GetRoomListAsync();
                return Ok(ApiResponse<List<RoomListDto>>.Success(rooms, "Odalar başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<RoomListDto>>.Fail($"Odalar listelenirken hata: {ex.Message}"));
            }
        }

        [HttpGet("getbyhotel/{hotelId}")]
        public async Task<IActionResult> GetRoomsByHotel(int hotelId)
        {
            if (hotelId <= 0)
            {
                return BadRequest(ApiResponse<List<RoomListDto>>.Fail("Geçerli bir otel ID'si giriniz."));
            }

            try
            {
                var rooms = await GetRoomListAsync(hotelId);
                return Ok(ApiResponse<List<RoomListDto>>.Success(rooms, "Otele ait odalar başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<RoomListDto>>.Fail($"Otele ait odalar listelenirken hata: {ex.Message}"));
            }
        }

        private async Task<List<RoomListDto>> GetRoomListAsync(int? hotelId = null)
        {
            string roomSql = @"SELECT Id, Name, Description, DailyPrice, PeopleCount, [Count], HotelId, HotelStar, CommentAverageStar
                FROM vw_RoomDetails";

            SqlParameter[] parameters = null;
            if (hotelId.HasValue)
            {
                roomSql += " WHERE HotelId = @pHotelId";
                parameters = new SqlParameter[] { new SqlParameter("@pHotelId", hotelId.Value) };
            }

            var roomTable = await DbScript.ExecuteQueryAsync(roomSql, parameters);
            var roomList = new List<RoomListDto>();

            if (roomTable == null || roomTable.Rows.Count == 0)
            {
                return roomList;
            }

            foreach (DataRow roomRow in roomTable.Rows)
            {
                var room = new RoomListDto
                {
                    Id = Convert.ToInt32(roomRow["Id"]),
                    Name = roomRow["Name"].ToString(),
                    Description = roomRow["Description"] != DBNull.Value ? roomRow["Description"].ToString() : "",
                    DailyPrice = Convert.ToDecimal(roomRow["DailyPrice"]),
                    PeopleCount = Convert.ToInt32(roomRow["PeopleCount"]),
                    Count = Convert.ToInt32(roomRow["Count"]),
                    HotelId = Convert.ToInt32(roomRow["HotelId"]),
                    HotelStar = Convert.ToInt32(roomRow["HotelStar"]),
                    CommentAverageStar = Convert.ToDecimal(roomRow["CommentAverageStar"])
                };

                string imagesSql = "SELECT Path FROM RoomImages WHERE RoomId = @pRoomId";
                var imagesTable = await DbScript.ExecuteQueryAsync(imagesSql, new SqlParameter[] { new SqlParameter("@pRoomId", room.Id) });
                if (imagesTable != null && imagesTable.Rows.Count > 0)
                {
                    foreach (DataRow imageRow in imagesTable.Rows)
                    {
                        room.ImageUrls.Add($"{Request.Scheme}://{Request.Host}/uploads/{imageRow["Path"].ToString().TrimStart('/')}");
                    }
                }

                string propertiesSql = @"
                    SELECT p.Id, p.Name
                    FROM RoomProperties rp
                    INNER JOIN Properties p ON rp.PropertyId = p.Id
                    WHERE rp.RoomId = @pRoomId";
                var propertiesTable = await DbScript.ExecuteQueryAsync(propertiesSql, new SqlParameter[] { new SqlParameter("@pRoomId", room.Id) });
                if (propertiesTable != null && propertiesTable.Rows.Count > 0)
                {
                    foreach (DataRow propertyRow in propertiesTable.Rows)
                    {
                        room.Properties.Add(new PropertyDto
                        {
                            Id = Convert.ToInt32(propertyRow["Id"]),
                            Name = propertyRow["Name"].ToString()
                        });
                    }
                }

                roomList.Add(room);
            }

            return roomList;
        }

        
        [HttpPost("add-property-room")]
        [Authorize(Roles = "Admin")] 
        public async Task<IActionResult> AddPropertyToRoom([FromBody] AddRoomPropertyDto model)
        {
            
            if (model.RoomId <= 0 || model.PropertyId <= 0)
            {
                return BadRequest(ApiResponse<string>.Fail("Geçerli bir Oda ID'si ve Özellik ID'si girmelisiniz."));
            }

            try
            {
                

                
                string checkRoomSql = "SELECT Id FROM Rooms WHERE Id = @pRoomId";
                var roomExists = await DbScript.ExecuteScalarAsync(checkRoomSql, new SqlParameter[] { new SqlParameter("@pRoomId", model.RoomId) });

                if (roomExists == null)
                {
                    return NotFound(ApiResponse<string>.Fail("Özellik eklemeye çalıştığınız oda bulunamadı!"));
                }

                string checkPropSql = "SELECT Id FROM Properties WHERE Id = @pPropertyId";
                var propExists = await DbScript.ExecuteScalarAsync(checkPropSql, new SqlParameter[] { new SqlParameter("@pPropertyId", model.PropertyId) });

                if (propExists == null)
                {
                    return NotFound(ApiResponse<string>.Fail("Eklemeye çalıştığınız özellik (Property) sistemde tanımlı değil!"));
                }

                string duplicateCheckSql = "SELECT COUNT(*) FROM RoomProperties WHERE RoomId = @pRoomId AND PropertyId = @pPropertyId";
                SqlParameter[] duplicateParams = new SqlParameter[]
                {
                    new SqlParameter("@pRoomId", model.RoomId),
                    new SqlParameter("@pPropertyId", model.PropertyId)
                };

                int isAlreadyAdded = Convert.ToInt32(await DbScript.ExecuteScalarAsync(duplicateCheckSql, duplicateParams));

                if (isAlreadyAdded > 0)
                {
                    return BadRequest(ApiResponse<string>.Fail("Bu özellik zaten bu odaya eklenmiş durumda!"));
                }

                
                string insertSql = "INSERT INTO RoomProperties (RoomId, PropertyId) VALUES (@pRoomId, @pPropertyId)";

                SqlParameter[] insertParams = new SqlParameter[]
                {
                    new SqlParameter("@pRoomId", model.RoomId),
                    new SqlParameter("@pPropertyId", model.PropertyId)
                };

                int etkilenenSatir = await DbScript.ExecuteCommandAsync(insertSql, insertParams);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<AddRoomPropertyDto>.Success(model, "Özellik odaya başarıyla eklendi!"));
                }
                else
                {
                    return BadRequest(ApiResponse<string>.Fail("Özellik odaya eklenirken bir sorun oluştu."));
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<string>.Fail($"Kritik Hata: {ex.Message}"));
            }
        }
        [HttpGet("detail/{id}")]
        public async Task<IActionResult> GetRoomDetail(int id)
        {
            if (id <= 0)
            {
                return BadRequest(ApiResponse<RoomDetailDto>.Fail("Geçerli bir oda ID'si giriniz."));
            }

            try
            {
                
                string roomSql = "SELECT Id, Name, Description, DailyPrice, PeopleCount, [Count], HotelId, HotelStar, CommentAverageStar FROM vw_RoomDetails WHERE Id = @pId";

                var roomTable = await DbScript.ExecuteQueryAsync(roomSql, new SqlParameter[] { new SqlParameter("@pId", id) });

                if (roomTable == null || roomTable.Rows.Count == 0)
                {
                    return NotFound(ApiResponse<RoomDetailDto>.Fail("Aradığınız oda sistemde bulunamadı."));
                }

                var roomRow = roomTable.Rows[0];

                RoomDetailDto roomDetail = new RoomDetailDto
                {
                    Id = Convert.ToInt32(roomRow["Id"]),
                    Name = roomRow["Name"].ToString(),
                    Description = roomRow["Description"] != DBNull.Value ? roomRow["Description"].ToString() : "",
                    DailyPrice = Convert.ToDecimal(roomRow["DailyPrice"]),
                    PeopleCount = Convert.ToInt32(roomRow["PeopleCount"]),
                    Count = Convert.ToInt32(roomRow["Count"]),
                    HotelId = Convert.ToInt32(roomRow["HotelId"]),
                    HotelStar = Convert.ToInt32(roomRow["HotelStar"]),
                    CommentAverageStar = Convert.ToDecimal(roomRow["CommentAverageStar"])
                };

                
                string imagesSql = "SELECT Path FROM RoomImages WHERE RoomId = @pId";
                var imagesTable = await DbScript.ExecuteQueryAsync(imagesSql, new SqlParameter[] { new SqlParameter("@pId", id) });

                if (imagesTable != null && imagesTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in imagesTable.Rows)
                    {
                        string fullPath = $"{Request.Scheme}://{Request.Host}/uploads/{row["Path"].ToString().TrimStart('/')}";
                        roomDetail.ImageUrls.Add(fullPath);
                    }
                }

                
                string propertiesSql = @"
            SELECT p.Id, p.Name 
            FROM RoomProperties rp
            INNER JOIN Properties p ON rp.PropertyId = p.Id
            WHERE rp.RoomId = @pId";

                var propertiesTable = await DbScript.ExecuteQueryAsync(propertiesSql, new SqlParameter[] { new SqlParameter("@pId", id) });

                if (propertiesTable != null && propertiesTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in propertiesTable.Rows)
                    {
                        roomDetail.Properties.Add(new PropertyDto
                        {
                            Id = Convert.ToInt32(row["Id"]),
                            Name = row["Name"].ToString()
                        });
                    }
                }

                
                string commentsSql = @"
            SELECT 
                c.Id, 
                c.Title, 
                c.CommentContent, 
                c.Star, 
                c.SendTime, 
                u.Name, 
                u.Surname
            FROM Comments c
            INNER JOIN Users u ON c.UserId = u.Id
            WHERE c.RoomId = @pId
            ORDER BY c.SendTime DESC"; 

                var commentsTable = await DbScript.ExecuteQueryAsync(commentsSql, new SqlParameter[] { new SqlParameter("@pId", id) });

                if (commentsTable != null && commentsTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in commentsTable.Rows)
                    {
                        
                        string fullName = $"{row["Name"]} {row["Surname"]}";

                        roomDetail.Comments.Add(new CommentDto
                        {
                            Id = Convert.ToInt32(row["Id"]),
                            Title = row["Title"] != DBNull.Value ? row["Title"].ToString() : "",
                            CommentContent = row["CommentContent"] != DBNull.Value ? row["CommentContent"].ToString() : "",
                            Star = Convert.ToDecimal(row["Star"]),
                            SendTime = Convert.ToDateTime(row["SendTime"]),
                            UserFullName = fullName.Trim()
                        });
                    }
                }

                
                return Ok(ApiResponse<RoomDetailDto>.Success(roomDetail, "Oda detayları, resimler, özellikler ve yorumlar başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<RoomDetailDto>.Fail($"Oda detayları işlenirken hata: {ex.Message}"));
            }
        }


    }
}
