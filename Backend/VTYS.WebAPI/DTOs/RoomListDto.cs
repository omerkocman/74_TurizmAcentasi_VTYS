namespace VTYS.WebAPI.DTOs
{
    public class RoomListDto
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public decimal DailyPrice { get; set; }
        public int PeopleCount { get; set; }
        public int Count { get; set; }
        public int HotelId { get; set; }
        public int HotelStar { get; set; }
        public decimal CommentAverageStar { get; set; }
        public List<string> ImageUrls { get; set; } = new List<string>();
        public List<PropertyDto> Properties { get; set; } = new List<PropertyDto>();
    }
}
