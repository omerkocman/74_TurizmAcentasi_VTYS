namespace VTYS.WebAPI.DTOs
{
    public class HotelRoomDto
    {
        public int RoomId { get; set; }
        public string RoomName { get; set; }
        public string RoomDescription { get; set; }
        public decimal RoomDailyPrice { get; set; }
        public int RoomPeopleCount { get; set; }
        public int RoomCount { get; set; }
    }
}
