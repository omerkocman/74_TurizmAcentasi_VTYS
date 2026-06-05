namespace VTYS.WebAPI.Models
{
    public class CommentModel
    {
        public int Id { get; set; }
        public string Title { get; set; }
        public string CommentContent { get; set; }
        public float Star { get; set; }
        public DateTime SendTime { get; set; }
    }
}
