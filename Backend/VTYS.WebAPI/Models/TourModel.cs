namespace VTYS.WebAPI.Models
{
    public class TourModel
    {
        public int Id { get; set; }
        public int Price { get; set; }
        public string Description { get; set; }
        public int CategoryId { get; set; }
        public string StartLocation { get; set; }
        public string EndLocation { get; set; }
        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
        public float StarPoint { get; set; }
        public string Images { get; set; }
    }
}
