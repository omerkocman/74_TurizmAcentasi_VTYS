using System.ComponentModel.DataAnnotations;

namespace VTYS.WebAPI.DTOs.Hotel
{
    public class HotelCreateDto
    {
        [Required(ErrorMessage = "Otel adı boş geçilemez!")]
        [StringLength(100, MinimumLength = 3)]
        public string Name { get; set; }
        [Required(ErrorMessage = "Otel adı boş geçilemez!")]
        [StringLength(100, MinimumLength = 3)]
        public string Description { get; set; }
        [Range(1, 5, ErrorMessage = "Yıldız 1 ile 5 arasında olmalıdır!")]
        public int StarPoint { get; set; }
        public List<IFormFile>? Images { get; set; }
    }
}
