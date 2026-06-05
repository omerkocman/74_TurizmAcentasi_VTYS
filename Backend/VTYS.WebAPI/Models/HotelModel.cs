namespace VTYS.WebAPI.Models
{
    public class HotelModel
    {
        public int Id { get; set; }
        public string Name { get; set; }
        public string Description { get; set; }
        public float StarPoint { get; set; }
        public List<string>? Images { get; set; }
    }
}
