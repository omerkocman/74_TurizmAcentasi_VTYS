namespace VTYS.WebAPI.DTOs
{
    public class CreateReservationDto
    {
        public int RoomId { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
    }
}
