# VTYS_V1 Otel Rezervasyon Sistemi - Proje Raporu

## Problem Tanımı

- Müşterilerin istedikleri tarih aralığında, belirli bir şehirde ve spesifik kişi kapasitesine (yetişkin ve çocuk sayısı) göre uygun otel/oda bulma süreçlerinin karmaşıklığı.
- Eşzamanlı yapılan otel rezervasyonlarında tarih çakışmalarının (mükerrer kayıtların) yaşanması ve veri tutarlılığının kaybolması riski.
- Sistem yöneticilerinin (admin); otel, oda, müşteri ve rezervasyon verilerini tek bir merkezden güvenli ve hızlı bir şekilde görüntüleyip yönetebileceği dinamik bir altyapı eksikliği.
- Bu proje; kullanıcıların esnek filtreleme kriterleriyle kolayca rezervasyon yapabilmesini sağlayan, çakışmaları veritabanı düzeyinde önleyen ve yöneticilere yönetim paneli üzerinden veri kontrolü sunan bir sistem ile bu problemleri çözmektedir.

## Yapılan Araştırmalar

Proje geliştirme sürecinde karşılaşılan temel zorluklar ve bunlara yönelik üretilen çözümler aşağıda listelenmiştir:

- **Eşzamanlı Rezervasyon Çakışmaları:** Birden fazla kullanıcının aynı anda aynı odayı rezerve etmeye çalışması durumunda tarih çakışmalarının nasıl önleneceği araştırılmıştır. Çözüm olarak, kontrol işlemleri uygulama (backend) katmanında değil; doğrudan veritabanı seviyesinde Trigger ve Stored Procedure yapıları kullanılarak çözülmüştür.
- **SQL Injection Önlemi:** Projede Entity Framework gibi bir ORM aracı kullanılmadığı için güvenlik zafiyetlerinin nasıl önleneceği araştırılmıştır. Çözüm olarak, doğrudan SQL sorguları yazılırken dışarıdan alınan tüm parametreler için ADO.NET üzerinden Parametrik Sorgu yapısı kullanılmıştır.
- **Tarih Formatı Uyuşmazlıkları:** Frontend (TypeScript) ve Backend (.NET) arasındaki tarih formatı uyuşmazlıklarını gidermek için ISO 8601 standartları araştırılmış ve API isteklerinde bu standart uygulanmıştır.

## Akış Şeması

Proje içerisinde yer alan temel algoritma ve işlemlerin şekilsel ifadesi aşağıdadır:

```mermaid
graph TD
    A[Sisteme Giriş] --> B{Kullanıcı Tipi?}

    %% User Akışı
    B -->|User| C[Ana Sayfa]
    C --> D[Otel Arama: Şehir, Tarih, Kapasite]
    D --> E[Uygun Otellerin/Odaların Listelenmesi]
    E --> F[Oda Seçimi ve Rezervasyon Oluşturma]
    F --> G[Kendi Rezervasyonlarımı Listeleme]
    G --> H[Çıkış]

    %% Admin Akışı
    B -->|Admin| I[Admin Paneli]
    I --> J[Otel Yönetimi: Ekle/Sil/Güncelle]
    I --> K[Oda Yönetimi: Ekle/Sil/Güncelle]
    I --> L[Tüm Rezervasyonları Görüntüleme/Yönetme]
    J --> H
    K --> H
    L --> H
```

## Yazılım Mimarisi

Projenin kodlanması aşamasında modüler bir istemci-sunucu (client-server) mimarisi benimsenmiştir:

- **Frontend (İstemci Katmanı):** Kullanıcı arayüzü, hem web hem de mobil (Android) platformlarında tek bir kod tabanıyla çalışabilen **React Native** teknolojisi kullanılarak TypeScript ile geliştirilmiştir.
- **Backend (Servis Katmanı):** Sistemin iş mantığı ve dışa açılan API uç noktaları **.NET Web API** kullanılarak RESTful mimari standartlarına uygun şekilde kodlanmıştır.
- **Veri Erişim Katmanı (Data Access):** Entity Framework gibi ORM araçları yerine doğrudan **Microsoft.Data.SqlClient** (ADO.NET) kütüphanesi tercih edilerek ham SQL sorguları ve Stored Procedure yapıları entegre edilmiştir.
- **Veritabanı Katmanı:** Veri bütünlüğünü sağlamak için **MSSQL** kullanılmış, tüm ilişkiler 5N (Normalizasyon) kurallarına uygun olarak tasarlanmıştır.

## Veri Tabanı Diyagramı

Aşağıda sistemin veritabanı mimarisini, tabloları ve aralarındaki ilişkileri (Primary Key, Foreign Key, Unique ve Check kısıtlayıcıları ile) gösteren ER diyagramı yer almaktadır.

```mermaid
erDiagram
    %% Tablolar ve Kolonlar
    Users {
        INT Id PK
        NVARCHAR Name
        NVARCHAR Surname
        NVARCHAR PhoneNumber
        NVARCHAR Email UK
        NVARCHAR Password
        CHAR Gender
        NVARCHAR Role
    }
    Hotels {
        INT Id PK
        NVARCHAR Name
        NVARCHAR Description
        DECIMAL StarPoint
    }
    Rooms {
        INT Id PK
        NVARCHAR Name
        DECIMAL DailyPrice
        INT PeopleCount
        INT Count
        NVARCHAR Description
    }
    Comments {
        INT Id PK
        NVARCHAR Title
        NVARCHAR CommentContent
        NUMERIC Star
        DATETIME SendTime
        INT UserId FK
        INT RoomId FK
    }
    HotelRoomInventory {
        INT Id PK
        INT Room_Id FK
        INT Hotel_Id FK
    }
    RoomComments {
        INT Id PK
        INT Comment_Id FK
        INT Room_Id FK
        INT User_Id FK
    }
    RoomReservations {
        INT Id PK
        DATETIME StartDate
        DATETIME EndDate
        INT RoomId FK
    }
    HotelImages {
        INT Id PK
        NVARCHAR Path
        INT HotelId FK
    }
    Properties {
        INT Id PK
        NVARCHAR Name
    }
    ReservationUsers {
        INT Id PK
        INT Reservation_Id FK
        INT User_Id FK
    }
    RoomImages {
        INT Id PK
        NVARCHAR Path
        INT RoomId FK
    }
    RoomProperties {
        INT Id PK
        INT PropertyId FK
        INT RoomId FK
    }

    %% İlişkiler (Bağlantılar)
    Users ||--o{ Comments : "Yapar"
    Users ||--o{ RoomComments : "Sahiptir"
    Users ||--o{ ReservationUsers : "Dahildir"

    Hotels ||--o{ HotelRoomInventory : "İçerir"
    Hotels ||--o{ HotelImages : "Sahiptir"

    Rooms ||--o{ HotelRoomInventory : "Bağlıdır"
    Rooms ||--o{ RoomReservations : "Rezerve Edilir"
    Rooms ||--o{ Comments : "Alır"
    Rooms ||--o{ RoomComments : "Detayıdır"
    Rooms ||--o{ RoomImages : "Sahiptir"
    Rooms ||--o{ RoomProperties : "Özelliğidir"

    Properties ||--o{ RoomProperties : "Tanımlar"

    RoomReservations ||--o{ ReservationUsers : "Kapsar"

    Comments ||--o{ RoomComments : "Aittir"
```

## Genel Yapı

VTYS_V1 projesi, otel rezervasyon süreçlerini otomatize eden ve yöneticilere merkezi veri kontrolü sağlayan bir sistemdir.

**Geliştirme Ortamı:**

- **Veritabanı:** MSSQL (Microsoft SQL Server)
- **Backend:** .NET Web API
- **Frontend:** React Native (TypeScript)

**Projenin Yüklenmesi ve Çalıştırılması:**

1. **Veritabanının Hazırlanması:** Teslim edilen `grupno_sql_betikleri.txt` dosyasındaki betikleri SQL Server üzerinde çalıştırarak veritabanını oluşturun. Bu işlem tabloları, View, Trigger ve Procedure yapılarını kuracak; ayrıca her tabloya sistemin test edilebilmesi için gerçeği yansıtan en az 10 adet dummy data (test verisi) ekleyecektir.
2. **Backend Kurulumu:** .NET API projesini açın. Bağlantı dizesini (Connection String) yerel ayarlarınıza göre güncelleyip projeyi derleyin.
3. **Frontend Kurulumu:** Frontend dizininde paket bağımlılıklarını kurmak için `npm install` komutunu, ardından uygulamayı başlatmak için `npm start` komutunu çalıştırın.

**Arayüz Örnek Görselleri:**

![Login Ekranı Ekran Görüntüsü](https://i.ibb.co/DHmYBJym/Login.jpg)
![Ana Sayfa Ekran Görüntüsü](https://i.ibb.co/60d7GMqn/Whats-App-mage-2026-06-05-at-15-37-32.jpg)
![Otel Ara Ekran Görüntüsü](https://i.ibb.co/NgzG9MNH/Search-Page.jpg)
![Rezervasyon Ekran Görüntüsü](https://i.ibb.co/QvNhRtPt/My-Reservations.jpg)
![Admin Paneli Ekran Görüntüsü](https://i.ibb.co/wrFBNhrT/Admin-Panel.jpg)

## Referanslar

Araştırma ve geliştirme aşamasında aşağıdaki kaynaklardan faydalanılmıştır:

- Özen, M. (n.d.). _.NET Core Web API Eğitim Serisi_ [Video oynatma listesi]. YouTube. https://www.youtube.com/playlist?list=PL2gZB_AT1f5bamKW97FvomAWKS4-xf9dO
- Bilelim Öğrenelim. (2025, Nisan 6). _Veri Tabanı Normalizasyonu ve Normal Formlar, 1NF, 2NF, 3NF, 4NF, 5NF, Boyce Codd Normal Form_ [Video]. YouTube. https://www.youtube.com/watch?v=LU0gU94PG8Y&t=2180s
- Kharshbachhav, N. (n.d.). _Normalization in DBMS: 1NF, 2NF, 3NF, BCNF, 4NF, 5NF_. Medium. https://medium.com/@nkharshbachhav/normalization-in-dbms-1nf-2nf-3nf-bcnf-4cnf-5cnf-1ef07f82e39d
- React Native. (n.d.). _Getting Started_. Resmi Dokümantasyon. https://reactnative.dev/docs/getting-started
- StackHawk. (n.d.). _.NET SQL Injection Guide: Examples and Prevention_. https://www.stackhawk.com/blog/net-sql-injection-guide-examples-and-prevention/
- Stack Overflow. (2008). _Given a DateTime object, how do I get an ISO 8601 date in string format?_ https://stackoverflow.com/questions/114983/given-a-datetime-object-how-do-i-get-an-iso-8601-date-in-string-format
