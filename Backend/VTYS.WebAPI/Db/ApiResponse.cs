using System.ComponentModel.DataAnnotations;

namespace VTYS.WebAPI.Db
{
    public class ApiResponse<T>
    {
        public bool IsSuccess { get; set; }

        public string? Message { get; set; }

        public T? Data { get; set; }

        public List<string>? Errors { get; set; }

        
        public static ApiResponse<T> Success(T data, string message = "İşlem başarıyla gerçekleşti.")
        {
            return new ApiResponse<T>
            {
                IsSuccess = true,
                Message = message,
                Data = data,
                Errors = null
            };
        }

        public static ApiResponse<T> Fail(List<string> errors, string message = "İşlem sırasında hatalar oluştu.")
        {
            return new ApiResponse<T>
            {
                IsSuccess = false,
                Message = message,
                Data = default, 
                Errors = errors
            };
        }

        public static ApiResponse<T> Fail(string error, string message = "İşlem başarısız.")
        {
            return new ApiResponse<T>
            {
                IsSuccess = false,
                Message = message,
                Data = default,
                Errors = new List<string> { error }
            };
        }
    }
}
