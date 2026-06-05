namespace VTYS.WebAPI.DTOs
{
    public class ReservationListDto
    {
        public int ReservationId { get; set; }  
        public DateTime StartDate { get; set; } 
        public DateTime EndDate { get; set; }   
        public int RoomId { get; set; }         
        public string RoomName { get; set; }    
        public decimal DailyPrice { get; set; } 
        public int TotalDays { get; set; }      
        public decimal TotalPrice { get; set; } 
    }
}
