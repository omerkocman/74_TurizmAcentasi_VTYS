namespace VTYS.WebAPI.DTOs
{
    public class RoomCreateDto
    {
        public string Name { get; set; }
        public float DailyPrice { get; set; }
        public int PeopleCount { get; set; }
        public int Count { get; set; }
        public string Description { get; set; }

        public int HotelId { get; set; }
        public List<IFormFile> Images { get; set; }
    }
}
