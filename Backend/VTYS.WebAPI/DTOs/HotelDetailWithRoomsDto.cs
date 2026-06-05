namespace VTYS.WebAPI.DTOs
{
    public class HotelDetailWithRoomsDto
    {
        public int HotelId { get; set; }
        public string HotelName { get; set; }
        public string HotelDescription { get; set; }
        public int HotelStarPoint { get; set; }
        public List<string> HotelImageUrls { get; set; } = new List<string>();
        public List<HotelRoomDto> Rooms { get; set; } = new List<HotelRoomDto>();
    }
}
