using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using VTYS.WebAPI.Db;
using VTYS.WebAPI.DTOs;

namespace VTYS.WebAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class CommentController : ControllerBase
    {
        [HttpPost("createcomment")]
        [Authorize]
        public async Task<IActionResult> Create(AddCommentDto model)
        {

            var tokenUserIdString = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                                 ?? User.FindFirst("sub")?.Value
                                 ?? User.FindFirst("id")?.Value;

            if (string.IsNullOrEmpty(tokenUserIdString))
            {
                return Unauthorized(ApiResponse<string>.Fail("Yetkisiz işlem! Geçerli bir token bulunamadı."));
            }

            int tokenUserId = Convert.ToInt32(tokenUserIdString);

            if (model.UserId > 0 && model.UserId != tokenUserId)
            {
                return BadRequest(ApiResponse<string>.Fail("Güvenlik İhlali: Sadece kendi adınıza yorum yapabilirsiniz!"));
            }

            if (model.Star < 1 || model.Star > 5)
            {
                return BadRequest(ApiResponse<string>.Fail("Yıldız puanı 1 ile 5 arasında olmalıdır."));
            }

            if (string.IsNullOrEmpty(model.CommentContent))
            {
                return BadRequest(ApiResponse<string>.Fail("Yorum içeriği boş bırakılamaz."));
            }

            if (!string.IsNullOrEmpty(model.Title) && model.Title.Length > 20)
            {
                return BadRequest(ApiResponse<string>.Fail("Yorum başlığı en fazla 20 karakter olabilir."));
            }

            if (model.CommentContent.Length > 200)
            {
                return BadRequest(ApiResponse<string>.Fail("Yorum içeriği en fazla 200 karakter olabilir."));
            }
            string checkRoomSql = "SELECT Id FROM Rooms WHERE Id = @checkRoomId";
            SqlParameter[] checkRoomParams = new SqlParameter[]
            {
                new SqlParameter("@checkRoomId", model.RoomId)
            };

            var roomExists = await DbScript.ExecuteScalarAsync(checkRoomSql, checkRoomParams);

            if (roomExists == null)
            {
                return NotFound(ApiResponse<string>.Fail("Yorum yapmaya çalıştığınız oda veritabanında bulunamadı!"));
            }


            string insertSql = @"INSERT INTO Comments 
                           (Title, CommentContent, Star, SendTime, UserId, RoomId) 
                           VALUES 
                           (@pTitle, @pCommentContent, @pStar, @pSendTime, @pUserId, @pRoomId)";

            SqlParameter[] insertParams = new SqlParameter[]
            {
                new SqlParameter("@pTitle", string.IsNullOrEmpty(model.Title) ? DBNull.Value : model.Title),
                new SqlParameter("@pCommentContent", model.CommentContent),
                new SqlParameter("@pStar", model.Star),
                new SqlParameter("@pSendTime", DateTime.Now),
                new SqlParameter("@pUserId", tokenUserId), 
                new SqlParameter("@pRoomId", model.RoomId)
            };

            try
            {
                int etkilenenSatir = await DbScript.ExecuteCommandAsync(insertSql, insertParams);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<AddCommentDto>.Success(model, "Yorumunuz başarıyla eklendi."));
                }
                else
                {
                    return BadRequest(ApiResponse<string>.Fail("Yorum eklenirken bir sorun oluştu."));
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<string>.Fail($"Kritik Hata: {ex.Message}"));
            }
        }
        [HttpGet("getbyroomcomment/{roomId}")]
        public async Task<IActionResult> GetByRoomcomment(int roomId)
        {
            if (roomId <= 0)
            {
                return BadRequest(ApiResponse<List<CommentListDto>>.Fail("Geçerli bir oda ID'si giriniz."));
            }

            try
            {
                
                string checkRoomSql = "SELECT Id FROM Rooms WHERE Id = @checkRoomId";
                SqlParameter[] checkRoomParams = new SqlParameter[]
                {
            new SqlParameter("@checkRoomId", roomId)
                };

                var roomExists = await DbScript.ExecuteScalarAsync(checkRoomSql, checkRoomParams);

                if (roomExists == null)
                {
                    return NotFound(ApiResponse<List<CommentListDto>>.Fail("Yorumlarını aradığınız oda veritabanında bulunamadı!"));
                }

                
                string sql = @"
            SELECT 
                c.Id, 
                c.Title, 
                c.CommentContent, 
                c.Star, 
                c.SendTime, 
                u.Name + ' ' + u.Surname AS UserName,
                r.Id AS RoomId,
                r.Name AS RoomName
            FROM Comments c
            INNER JOIN Users u ON c.UserId = u.Id
            INNER JOIN Rooms r ON c.RoomId = r.Id
            WHERE c.RoomId = @pRoomId
            ORDER BY c.SendTime DESC";

                SqlParameter[] parameters = new SqlParameter[]
                {
            new SqlParameter("@pRoomId", roomId)
                };

                var dataTable = await DbScript.ExecuteQueryAsync(sql, parameters);

                List<CommentListDto> commentList = new List<CommentListDto>();

                if (dataTable != null && dataTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in dataTable.Rows)
                    {
                        commentList.Add(new CommentListDto
                        {
                            Id = Convert.ToInt32(row["Id"]),
                            Title = row["Title"] != DBNull.Value ? row["Title"].ToString() : "",
                            CommentContent = row["CommentContent"].ToString(),
                            Star = Convert.ToDecimal(row["Star"]),
                            SendTime = Convert.ToDateTime(row["SendTime"]),
                            UserName = row["UserName"].ToString(),
                            RoomId = Convert.ToInt32(row["RoomId"]),
                            RoomName = row["RoomName"].ToString()
                        });
                    }
                }

                
                return Ok(ApiResponse<List<CommentListDto>>.Success(commentList, "Odaya ait yorumlar getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<CommentListDto>>.Fail($"Yorumlar getirilirken kritik hata: {ex.Message}"));
            }
        }

        [HttpGet("getall")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> GetAllComments()
        {
            try
            {
                string sql = @"
            SELECT 
                c.Id, 
                c.Title, 
                c.CommentContent, 
                c.Star, 
                c.SendTime, 
                u.Name + ' ' + u.Surname AS UserName,
                r.Id AS RoomId,
                r.Name AS RoomName
            FROM Comments c
            INNER JOIN Users u ON c.UserId = u.Id
            INNER JOIN Rooms r ON c.RoomId = r.Id
            ORDER BY c.SendTime DESC";

                var dataTable = await DbScript.ExecuteQueryAsync(sql);
                List<CommentListDto> commentList = new List<CommentListDto>();

                if (dataTable != null && dataTable.Rows.Count > 0)
                {
                    foreach (System.Data.DataRow row in dataTable.Rows)
                    {
                        commentList.Add(new CommentListDto
                        {
                            Id = Convert.ToInt32(row["Id"]),
                            Title = row["Title"] != DBNull.Value ? row["Title"].ToString() : "",
                            CommentContent = row["CommentContent"].ToString(),
                            Star = Convert.ToDecimal(row["Star"]),
                            SendTime = Convert.ToDateTime(row["SendTime"]),
                            UserName = row["UserName"].ToString(),
                            RoomId = Convert.ToInt32(row["RoomId"]),
                            RoomName = row["RoomName"].ToString()
                        });
                    }
                }

                return Ok(ApiResponse<List<CommentListDto>>.Success(commentList, "Yorumlar başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<CommentListDto>>.Fail($"Yorumlar listelenirken kritik hata: {ex.Message}"));
            }
        }
    }
}
