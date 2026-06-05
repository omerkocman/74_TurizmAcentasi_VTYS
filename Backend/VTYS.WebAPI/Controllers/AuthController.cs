using System.Reflection;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity.Data;
using Microsoft.AspNetCore.Mvc;
using VTYS.WebAPI.Db;
using VTYS.WebAPI.DTOs;
using VTYS.WebAPI.DTOs.User;
using VTYS.WebAPI.Services;
using Microsoft.Data.SqlClient;


namespace VTYS.WebAPI.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class AuthController : ControllerBase
    {
        private readonly JwtService _jwtService;
        public AuthController(JwtService jwtService)
        {
            _jwtService = jwtService;
        }
        [AllowAnonymous]
        [HttpPost("login")]
        public async Task<IActionResult> Login(LoginDto loginRequest)
        {
            var user = await DbScript.GetUserByEmailFromDb(loginRequest.Email);

            if (user!=null)
            {
                bool isPasswordValid = BCrypt.Net.BCrypt.Verify(loginRequest.Password, user.Password);
                if (!isPasswordValid)
                {
                    // ŞİFRE YANLIŞSA
                    return BadRequest(ApiResponse<string>.Fail(
                        error: "Giriş başarısız.",
                        message: "E-posta veya şifre hatalı."
                    ));
                }
                var token = _jwtService.GenerateToken(user.Id.ToString(), loginRequest.Email,user.Role);

                return Ok(ApiResponse<string>.Success(
                    data: token,
                    message: "Giriş başarılı."
                ));
            }

            return Unauthorized();
        }
        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] UserCreateDto model)
        {
            try
            {
                string spName = "sp_YeniKullaniciEkle";

                SqlParameter[] parameters = new SqlParameter[]
                {
                    new SqlParameter("@Name", model.Name),
                    new SqlParameter("@Surname", model.Surname),
                    new SqlParameter("@PhoneNumber", model.PhoneNumber),
                    new SqlParameter("@Email", model.Email),
                    
                    new SqlParameter("@Password", model.Password), 
                    
                    new SqlParameter("@Gender", string.IsNullOrEmpty(model.Gender) ? DBNull.Value : model.Gender)
                };

                var resultTable = await DbScript.ExecuteQueryAsync(spName, parameters);

                if (resultTable != null && resultTable.Rows.Count > 0)
                {
                    int newUserId = Convert.ToInt32(resultTable.Rows[0]["NewUserId"]);

                    return Ok(ApiResponse<int>.Success(newUserId, "Kullanıcı kaydı başarıyla tamamlandı!"));
                }

                return BadRequest(ApiResponse<string>.Fail("Kayıt işlemi sırasında bilinmeyen bir hata oluştu."));
            }
            catch (Exception ex)
            {
                return BadRequest(ApiResponse<string>.Fail(ex.Message));
            }
        }
    }
}
