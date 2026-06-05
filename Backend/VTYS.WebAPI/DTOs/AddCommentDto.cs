namespace VTYS.WebAPI.DTOs
{
    public class AddCommentDto
    {
        public string Title { get; set; }
        public string CommentContent { get; set; }
        public int Star { get; set; }
        public int RoomId { get; set; }

        public int UserId { get; set; }           
    }
}
