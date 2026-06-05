namespace VTYS.WebAPI.Models
{
    public class ReservationModel
    {
        public int Id { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }

        public int ?RoomId { get; set; }
        public int ?TicketId { get; set; }
        public int ?HotelId { get; set; }
    }
}
