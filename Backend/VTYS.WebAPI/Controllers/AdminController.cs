using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using VTYS.WebAPI.Db;
using VTYS.WebAPI.DTOs;
using Microsoft.Data.SqlClient;


namespace VTYS.WebAPI.Controllers
{
    [Authorize(Roles = "Admin")]
    [Route("api/[controller]")]
    [ApiController]
    public class AdminController : ControllerBase
    {
        [HttpGet("dashboard-stats")]
        public async Task<IActionResult> GetDashboardStats()
        {
            try
            {
                
                string sql = "SELECT OtelSayisi, OdaSayisi, RezervasyonSayisi, YorumSayisi, KullaniciSayisi FROM vw_AdminDashboardStats";

                var table = await DbScript.ExecuteQueryAsync(sql, null);

                
                if (table == null || table.Rows.Count == 0)
                {
                    return NotFound(ApiResponse<AdminDashboardDto>.Fail("İstatistik verilerine ulaşılamadı."));
                }

                var row = table.Rows[0];

                
                AdminDashboardDto stats = new AdminDashboardDto
                {
                    OtelSayisi = Convert.ToInt32(row["OtelSayisi"]),
                    OdaSayisi = Convert.ToInt32(row["OdaSayisi"]),
                    RezervasyonSayisi = Convert.ToInt32(row["RezervasyonSayisi"]),
                    YorumSayisi = Convert.ToInt32(row["YorumSayisi"]),
                    KullaniciSayisi = Convert.ToInt32(row["KullaniciSayisi"])
                };

                
                return Ok(ApiResponse<AdminDashboardDto>.Success(stats, "Dashboard istatistikleri başarıyla yüklendi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<AdminDashboardDto>.Fail($"İstatistikler çekilirken bir hata oluştu: {ex.Message}"));
            }
        }
        [HttpDelete("reservations/cancel/{reservationId}")]
        public async Task<IActionResult> CancelReservationAsAdmin(int reservationId)
        {
            try
            {
                string sql = @"
                    BEGIN TRY
                        BEGIN TRANSACTION;
                        
                        -- 1. Önce köprü tablodan sil (Kimin olduğunun önemi yok, acımadan sil)
                        DELETE FROM ReservationUsers WHERE Reservation_Id = @ReservationId;
                        
                        -- 2. Sonra ana tablodan sil (Odayı boşa çıkar)
                        DELETE FROM RoomReservations WHERE Id = @ReservationId;
                        
                        COMMIT TRANSACTION;
                    END TRY
                    BEGIN CATCH
                        ROLLBACK TRANSACTION;
                        THROW;
                    END CATCH";

                SqlParameter[] parametreler = new SqlParameter[]
                {
                    new SqlParameter("@ReservationId", reservationId)
                };

                int etkilenenSatir = await DbScript.ExecuteCommandAsync(sql, parametreler);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<string>.Success(null, "Admin yetkisiyle rezervasyon başarıyla silindi ve oda boşa çıkarıldı."));
                }

                return BadRequest(ApiResponse<string>.Fail("Silinecek rezervasyon sistemde bulunamadı."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<string>.Fail($"Admin silme işlemi sırasında kritik hata: {ex.Message}"));
            }
        }
    }
}
