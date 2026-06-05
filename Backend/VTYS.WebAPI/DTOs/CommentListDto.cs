namespace VTYS.WebAPI.DTOs
{
    public class CommentListDto
    {
        public int Id { get; set; }
        public string Title { get; set; }         
        public string CommentContent { get; set; } 
        public decimal Star { get; set; }         
        public DateTime SendTime { get; set; }    
        public string UserName { get; set; }      
        public int RoomId { get; set; }
        public string RoomName { get; set; }
    }
}
