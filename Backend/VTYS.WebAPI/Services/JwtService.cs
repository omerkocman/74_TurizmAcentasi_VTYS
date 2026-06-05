using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.Tokens;

namespace VTYS.WebAPI.Services
{
    public class JwtService
    {
        private readonly IConfiguration _config;

        public JwtService(IConfiguration config)
        {
            _config = config;

        }
        public string GenerateToken(string userId,string name,string role)
        {
            var key = Encoding.UTF8.GetBytes(_config["Jwt:Key"]);
            var issuer = _config["Jwt:Issuer"];
            var audience = _config["Jwt:Audience"];
            var expires = DateTime.UtcNow.AddMinutes(int.Parse(_config["Jwt:Expires"]));
            var normalizedRole = string.Equals(role, "admin", StringComparison.OrdinalIgnoreCase) ? "Admin" : "User";

            var claims = new List<Claim>
            {
                new Claim(JwtRegisteredClaimNames.Sub,userId),
                new Claim("name",name),
                new Claim(JwtRegisteredClaimNames.Iss,issuer),
                new Claim(ClaimTypes.Role,normalizedRole),
                new Claim("role", normalizedRole)

            };
            var token = new JwtSecurityToken(
                issuer,
                audience,
                claims,
                expires:expires,
                signingCredentials:new SigningCredentials(
                    new SymmetricSecurityKey(key),
                    SecurityAlgorithms.HmacSha256
                )
            );
            return new JwtSecurityTokenHandler().WriteToken(token);
        }
    }
}
