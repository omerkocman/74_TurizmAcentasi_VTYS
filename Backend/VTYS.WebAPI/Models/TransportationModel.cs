namespace VTYS.WebAPI.Models
{
    public class TransportationModel
    {
        public int Id { get; set; }
        public int CompanyId { get; set; }
        public int CategoryId { get; set; }
        public string StartLocation { get; set; }
        public string EndLocation { get; set; }
        public int price { get; set; }

        public DateTime StartDate { get; set; }
        public DateTime EndDate { get; set; }
    }
}
