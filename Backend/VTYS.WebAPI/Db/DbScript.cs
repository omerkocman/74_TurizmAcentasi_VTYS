using System.Data;
using Microsoft.Data.SqlClient;
using Microsoft.AspNetCore.Hosting.Server;
using VTYS.WebAPI.Models;
using Microsoft.AspNetCore.Http.HttpResults;

namespace VTYS.WebAPI.Db
{
    public static class DbScript
    {
        static string _connectionString = "Data Source=DESKTOP-65Q199B;Initial Catalog=VTYS;Integrated Security=True;Persist Security Info=False;Pooling=False;MultipleActiveResultSets=False;Encrypt=True;TrustServerCertificate=True;Application Name=\"SQL Server Management Studio\";Command Timeout=0";



        // Sorguyu çalıştırıp veri dönen asenkron metod
        public static async Task<DataTable> ExecuteQueryAsync(string sql, SqlParameter[] parameters = null)
        {
            DataTable dataTable = new DataTable();

            using (SqlConnection connection = new SqlConnection(_connectionString))
            {
                using (SqlCommand command = new SqlCommand(sql, connection))
                {
                    if (parameters != null)
                    {
                        command.Parameters.AddRange(parameters);
                    }

                    connection.Open();
                    using (SqlDataReader reader = await command.ExecuteReaderAsync())
                    {
                        dataTable.Load(reader);
                    }
                }
            }
            return dataTable;
        }
        public static async Task<int> ExecuteCommandAsync(string sql, params SqlParameter[] parameters)
        {
            using (SqlConnection conn = new SqlConnection(_connectionString))
            {
                using (SqlCommand cmd = new SqlCommand(sql, conn))
                {
                    if (parameters != null && parameters.Length > 0)
                    {
                        cmd.Parameters.AddRange(parameters);
                    }

                    await conn.OpenAsync();

                    int affectedRows = await cmd.ExecuteNonQueryAsync();

                    return affectedRows;
                }
            }
        }
        public static async Task<UserModel?> GetUserByEmailFromDb(string mail)
        {
            string sql = @"Select * FROM Users WHERE Email = @Email";
            SqlParameter[] parameters = null;
            parameters = new SqlParameter[] { new SqlParameter("@Email",mail)};

            var deger = await ExecuteQueryAsync(sql, parameters);

            if (deger!=null)
            {
                DataRow row = deger.Rows[0];
                UserModel user = new UserModel
                {
                    Id = Convert.ToInt32(row["Id"]),
                    Email = row["Email"].ToString(),
                    Password = row["Password"].ToString(),
                    Name = row["Name"].ToString(),
                    SurName = row["PhoneNumber"].ToString(),
                    PhoneNumber = row["Email"].ToString(),
                    Gender = row["Gender"].ToString(),
                    Role = row["Role"].ToString(),


                };
                return user;
            }
            return null;
        }

        //çalıştırdığımızda son işlem yaptığımız değişkenin id sini veren fıonksiyon
        public static async Task<object> ExecuteScalarAsync(string commandText, SqlParameter[] parameters)
        {
            using (SqlConnection connection = new SqlConnection(_connectionString))
            {
                using (SqlCommand command = new SqlCommand(commandText, connection))
                {
                    if (parameters != null)
                    {
                        command.Parameters.AddRange(parameters);
                    }

                    await connection.OpenAsync();
                    return await command.ExecuteScalarAsync();
                }
            }
        
        }

    }
}
