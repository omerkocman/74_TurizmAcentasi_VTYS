using System.Diagnostics.Metrics;
using Microsoft.AspNetCore.Mvc;

namespace VTYS.WebAPI.Services
{
    public class FilesService
    {
        private readonly IWebHostEnvironment _environment;
        private string UploadsRoot => Path.Combine(_environment.ContentRootPath,"wwwroot", "uploads");
        public FilesService(IWebHostEnvironment environment)
        {
            _environment = environment;
        }
        private static string SanitizeFileName(string fileName)
        {
            foreach (var c in Path.GetInvalidFileNameChars())
            {
                fileName = fileName.Replace(c, '_');
            }
            fileName = fileName.Replace(' ', '-');
            return fileName;
        }
        private static bool IsAllowedExtension(string fileName)
        {
            var allowed = new[] { ".jpg", ".png", ".pdf",".jpeg" };
            var ext = Path.GetExtension(fileName).ToLowerInvariant();
            return allowed.Contains(ext);
        }
        public async Task<bool> UploadSingle([FromBody]IFormFile file,CancellationToken cancellationToken)
        {
            if (file is null || file.Length == 0) return false;
            Console.WriteLine("geçti1");

            if (!IsAllowedExtension(file.FileName)) return false;
            Console.WriteLine("geçti");
            Directory.CreateDirectory(UploadsRoot);

            var safeName = $"{Guid.NewGuid():N}_{SanitizeFileName(file.FileName)}";
            var fullPath = Path.Combine(UploadsRoot, safeName);

            await using var fs = System.IO.File.Create(fullPath);
            await file.CopyToAsync(fs,cancellationToken);

            return true;
        }
        public async Task<List<string>> UploadMultiple([FromBody] List<IFormFile> files, CancellationToken cancellationToken)
        {
            
            if (files is null || files.Count == 0) return null;
            Console.WriteLine("geçti1");
            foreach (var file in files)
            {
                if (!IsAllowedExtension(file.FileName)) return null;
            }
            var paths = new List<string>();
            foreach (var file in files)
            {

                Directory.CreateDirectory(UploadsRoot);
                var safeName = $"{Guid.NewGuid():N}_{SanitizeFileName(file.FileName)}";
                
                var fullPath = Path.Combine(UploadsRoot, safeName);
                paths.Add(safeName);

                await using var fs = System.IO.File.Create(fullPath);
                await file.CopyToAsync(fs, cancellationToken);


            }

            return paths;
        }
        public async Task<bool> DeleteSingle(string filePath)
        {
            try
            {
                if (filePath != null)
                {
                    string fileFullPath = Path.Combine(UploadsRoot, filePath);
                    Console.WriteLine(fileFullPath);
                    if (File.Exists(fileFullPath))
                    {
                        File.Delete(fileFullPath);
                        Console.WriteLine("dosya var");
                        return true;
                    }

                }
            }
            catch (Exception)
            {

                return false;
            }
            return false;
            
        }


    }
}
