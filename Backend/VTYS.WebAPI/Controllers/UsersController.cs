using System.Collections;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.IdentityModel.Tokens.Experimental;
using VTYS.WebAPI.Db;
using VTYS.WebAPI.DTOs;
using VTYS.WebAPI.DTOs.User;
using VTYS.WebAPI.Models;

namespace VTYS.WebAPI.Controllers
{

    [Route("api/[controller]")]
    [ApiController]

    public class UsersController : ControllerBase
    {
        /*
        [HttpPost("create/{companyId}")]
        public async Task<IActionResult> CreateUserAsync([FromRoute] int companyId, [FromQuery] bool isActive, [FromBody] CreateUserDto createUserDto)
        {
            string sql = $"SELECT * FROM {tableName}";
            int result = await DbScript.ExecuteCommandAsync(sql, parameters);
            int a;

            ArrayList users = new ArrayList();
            users.Add(1);
            foreach (var item in users)
            {
                a = (int)item;
            }
            return Ok(new { companyId, isActive, createUserDto });
        }
    }*/
        [HttpPost("create-user")]
        public async Task<IActionResult> CreateUser([FromBody] UserCreateDto model)
        {
            try
            {
                if (model.Password.Length<6)
                {
                    return BadRequest(ApiResponse<String>.Fail("şifre en az 6 karakter olmalıdır"));
                }
                string hashedPassword = BCrypt.Net.BCrypt.HashPassword(model.Password);

                string sql = "EXEC sp_YeniKullaniciEkle @Name, @Surname, @PhoneNumber, @Email, @Password, @Gender";

                SqlParameter[] parametreler = new SqlParameter[]
                {
            new SqlParameter("@Name", model.Name),
            new SqlParameter("@Surname", model.Surname),
            new SqlParameter("@PhoneNumber", (object)model.PhoneNumber ?? DBNull.Value),
            new SqlParameter("@Email", model.Email),
            new SqlParameter("@Password", hashedPassword),
            new SqlParameter("@Gender", (object)model.Gender ?? DBNull.Value)
                };

                int etkilenenSatir = await DbScript.ExecuteCommandAsync(sql, parametreler);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<UserCreateDto>.Success(model, "Başarılı şekilde eklendi kralinyo"));
                }
                else
                {
                    return BadRequest(ApiResponse<UserCreateDto>.Fail("Ekleyemedik kralinyo"));
                }
            }
            catch (Exception ex)
            {
                return BadRequest(ApiResponse<UserCreateDto>.Fail(ex.Message));
            }
        }

        [HttpGet("getall")]
        [Authorize(Roles = "Admin")]
        public async Task<IActionResult> GetAllUsers()
        {
            try
            {
                string sql = "SELECT Id, Name, Surname, PhoneNumber, Email, Gender, Role FROM Users ORDER BY Id DESC";
                var dataTable = await DbScript.ExecuteQueryAsync(sql);

                var users = new List<UserProfileDto>();
                foreach (System.Data.DataRow row in dataTable.Rows)
                {
                    users.Add(new UserProfileDto
                    {
                        Id = Convert.ToInt32(row["Id"]),
                        Name = row["Name"].ToString(),
                        Surname = row["Surname"].ToString(),
                        PhoneNumber = row["PhoneNumber"] != DBNull.Value ? row["PhoneNumber"].ToString() : "",
                        Email = row["Email"].ToString(),
                        Gender = row["Gender"] != DBNull.Value ? row["Gender"].ToString() : "",
                        Role = row["Role"].ToString()
                    });
                }

                return Ok(ApiResponse<List<UserProfileDto>>.Success(users, "Kullanıcılar başarıyla getirildi."));
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<List<UserProfileDto>>.Fail($"Kullanıcılar listelenirken hata: {ex.Message}"));
            }
        }

        [HttpGet("my-profile")]
        [Authorize] 
        public async Task<IActionResult> GetMyProfile()
        {
            var tokenUserIdString = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                                 ?? User.FindFirst("id")?.Value;

            if (string.IsNullOrEmpty(tokenUserIdString))
            {
                return Unauthorized(ApiResponse<UserProfileDto>.Fail("Geçersiz oturum! Lütfen tekrar giriş yapın."));
            }

            int userId = Convert.ToInt32(tokenUserIdString);

            string sql = "SELECT Id, Name, Surname, PhoneNumber, Email, Gender, Role FROM Users WHERE Id = @pUserId";

            SqlParameter[] parameters = new SqlParameter[]
            {
                new SqlParameter("@pUserId", userId)
            };

            try
            {
                var dataTable = await DbScript.ExecuteQueryAsync(sql, parameters);

                if (dataTable != null && dataTable.Rows.Count > 0)
                {
                    var row = dataTable.Rows[0];

                    UserProfileDto profile = new UserProfileDto
                    {
                        Id = Convert.ToInt32(row["Id"]),
                        Name = row["Name"].ToString(),
                        Surname = row["Surname"].ToString(),
                        PhoneNumber = row["PhoneNumber"] != DBNull.Value ? row["PhoneNumber"].ToString() : "",
                        Email = row["Email"].ToString(),
                        Gender = row["Gender"] != DBNull.Value ? row["Gender"].ToString() : "",
                        Role = row["Role"].ToString()
                    };

                    return Ok(ApiResponse<UserProfileDto>.Success(profile, "Profil bilgileri başarıyla getirildi."));
                }
                else
                {
                    return NotFound(ApiResponse<UserProfileDto>.Fail("Kullanıcı profili sistemde bulunamadı!"));
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<UserProfileDto>.Fail($"Profil bilgileri çekilirken hata: {ex.Message}"));
            }
        }
        [HttpPut("update-profile")]
        [Authorize] 
        public async Task<IActionResult> UpdateProfile([FromBody] UpdateProfileDto model)
        {
            var tokenUserIdString = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                                 ?? User.FindFirst("id")?.Value;

            if (string.IsNullOrEmpty(tokenUserIdString))
            {
                return Unauthorized(ApiResponse<string>.Fail("Geçersiz oturum! Lütfen tekrar giriş yapın."));
            }

            int userId = Convert.ToInt32(tokenUserIdString);

            if (string.IsNullOrEmpty(model.Name) || string.IsNullOrEmpty(model.Surname))
            {
                return BadRequest(ApiResponse<string>.Fail("Ad ve Soyad alanları boş bırakılamaz!"));
            }

            if (string.IsNullOrEmpty(model.Email))
            {
                return BadRequest(ApiResponse<string>.Fail("E-posta alanı boş bırakılamaz!"));
            }

            if (!string.IsNullOrEmpty(model.Gender) && model.Gender.Length > 1)
            {
                return BadRequest(ApiResponse<string>.Fail("Cinsiyet alanı sadece tek bir karakter olmalıdır (E/K veya M/F)."));
            }

            string sql = @"UPDATE Users 
                   SET Name = @pName, 
                       Surname = @pSurname, 
                       PhoneNumber = @pPhoneNumber, 
                       Email = @pEmail, 
                       Gender = @pGender 
                   WHERE Id = @pUserId";

            SqlParameter[] parameters = new SqlParameter[]
            {
        new SqlParameter("@pName", model.Name),
        new SqlParameter("@pSurname", model.Surname),
        new SqlParameter("@pPhoneNumber", string.IsNullOrEmpty(model.PhoneNumber) ? DBNull.Value : model.PhoneNumber),
        new SqlParameter("@pEmail", model.Email),
        new SqlParameter("@pGender", string.IsNullOrEmpty(model.Gender) ? DBNull.Value : model.Gender),
        new SqlParameter("@pUserId", userId) // Güncellenecek kişiyi token'dan aldığımız ID ile kilitliyoruz
            };

            try
            {
                int etkilenenSatir = await DbScript.ExecuteCommandAsync(sql, parameters);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<UpdateProfileDto>.Success(model, "Profil bilgileriniz başarıyla güncellendi."));
                }
                else
                {
                    return NotFound(ApiResponse<string>.Fail("Profil güncellenirken bir sorun oluştu veya kullanıcı bulunamadı."));
                }
            }
            catch (Exception ex)
            {
                // Eğer veritabanında Email alanı UNIQUE (Tekil) olarak ayarlandıysa ve kullanıcı başkasının e-postasını yazmaya çalışırsa hata buraya düşer
                return StatusCode(500, ApiResponse<string>.Fail($"Profil güncellenirken kritik hata: {ex.Message}"));
            }
        }
        [HttpPut("change-password")]
        [Authorize]
        public async Task<IActionResult> ChangePassword([FromBody] ChangePasswordDto model)
        {
            var tokenUserIdString = User.FindFirst(ClaimTypes.NameIdentifier)?.Value
                                 ?? User.FindFirst("id")?.Value;

            if (string.IsNullOrEmpty(tokenUserIdString))
            {
                return Unauthorized(ApiResponse<string>.Fail("Geçersiz oturum! Lütfen tekrar giriş yapın."));
            }

            int userId = Convert.ToInt32(tokenUserIdString);

            if (string.IsNullOrEmpty(model.Email))
            {
                return BadRequest(ApiResponse<string>.Fail("Güvenliğiniz için e-posta adresinizi girmelisiniz!"));
            }

            if (string.IsNullOrEmpty(model.OldPassword) || string.IsNullOrEmpty(model.NewPassword))
            {
                return BadRequest(ApiResponse<string>.Fail("Eski ve yeni şifre alanları boş bırakılamaz!"));
            }

            if (model.NewPassword != model.ConfirmNewPassword)
            {
                return BadRequest(ApiResponse<string>.Fail("Yeni şifreler birbiriyle uyuşmuyor!"));
            }

            if (model.OldPassword == model.NewPassword)
            {
                return BadRequest(ApiResponse<string>.Fail("Yeni şifreniz eski şifrenizle aynı olamaz!"));
            }

            if (model.NewPassword.Length < 6)
            {
                return BadRequest(ApiResponse<string>.Fail("Yeni şifreniz en az 6 karakter olmalıdır."));
            }

            try
            {
                string checkSql = "SELECT Email, Password FROM Users WHERE Id = @pUserId";
                SqlParameter[] checkParams = new SqlParameter[]
                {
            new SqlParameter("@pUserId", userId)
                };

                var dataTable = await DbScript.ExecuteQueryAsync(checkSql, checkParams);

                if (dataTable == null || dataTable.Rows.Count == 0)
                {
                    return NotFound(ApiResponse<string>.Fail("Kullanıcı bulunamadı."));
                }

                var row = dataTable.Rows[0];
                string currentEmailInDb = row["Email"].ToString();
                string currentHashedPasswordInDb = row["Password"].ToString(); // DB'den HASH'li veri geliyor

                if (!string.Equals(currentEmailInDb, model.Email, StringComparison.OrdinalIgnoreCase))
                {
                    return BadRequest(ApiResponse<string>.Fail("Girdiğiniz e-posta adresi hesabınızla uyuşmuyor!"));
                }

                bool isPasswordValid = BCrypt.Net.BCrypt.Verify(model.OldPassword, currentHashedPasswordInDb);

                if (!isPasswordValid)
                {
                    return BadRequest(ApiResponse<string>.Fail("Mevcut şifrenizi yanlış girdiniz!"));
                }

                string hashedNewPassword = BCrypt.Net.BCrypt.HashPassword(model.NewPassword);

                string updateSql = "UPDATE Users SET Password = @pNewPassword WHERE Id = @pUserId";
                SqlParameter[] updateParams = new SqlParameter[]
                {
            new SqlParameter("@pNewPassword", hashedNewPassword), // Artık Hash'li şifreyi yolluyoruz!
            new SqlParameter("@pUserId", userId)
                };

                int etkilenenSatir = await DbScript.ExecuteCommandAsync(updateSql, updateParams);

                if (etkilenenSatir > 0)
                {
                    return Ok(ApiResponse<string>.Success(null, "Şifreniz başarıyla değiştirildi."));
                }
                else
                {
                    return BadRequest(ApiResponse<string>.Fail("Şifre güncellenirken bir sorun oluştu."));
                }
            }
            catch (Exception ex)
            {
                return StatusCode(500, ApiResponse<string>.Fail($"Kritik Hata: {ex.Message}"));
            }
        }
    }
}
