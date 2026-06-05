using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace VTYS.WebAPI.Models
{
    [Table("Users")]
    public class UserModel
    {
        [Key]
        public int Id { get; set; }

        [Required(ErrorMessage = "Müşteri adı zorunludur.")]
        [MaxLength(50)]
        public required string Name { get; set; }
        [Required(ErrorMessage = "Müşteri soyadı zorunludur.")]
        [MaxLength(50)]
        public required string SurName { get; set; }
        [Required(ErrorMessage = "Telefon numarası zorunludur.")]
        [MaxLength(20)]
        public required string PhoneNumber { get; set; }
        [Required(ErrorMessage = "E-posta adresi zorunludur.")]
        [EmailAddress(ErrorMessage = "Geçerli bir e-posta adresi giriniz.")]
        [MaxLength(255)]
        public required string Email { get; set; }
        [Required]
        [MaxLength(64)]
        public required string Password { get; set; }
        [MaxLength(1)]
        public string ?Gender { get; set; }
        [Required]
        public required string Role { get; set; }
    }
}
