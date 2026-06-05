namespace VTYS.WebAPI.DTOs
{
    public class CommentDto
    {
        public int Id { get; set; }
        public string Title { get; set; }
        public string CommentContent { get; set; }
        public decimal Star { get; set; }
        public DateTime SendTime { get; set; }
        public string UserFullName { get; set; }    
    }
}
