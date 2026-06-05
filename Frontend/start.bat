@echo off
color 0A
echo Projeler baslatiliyor, lutfen bekleyin...

:: 1. Web API'yi baslatan komut
echo Web API baslatiliyor...
cd "C:\Users\Batınay\Desktop\vtysproje_son\vtysproje\vtysproje_frontend\VTYS_api\VTYS\VTYS.WebAPI"
start cmd /k "dotnet run" 

:: 2. React Frontend'i baslatan komut
echo React Frontend baslatiliyor...
cd "C:\Users\Batınay\Desktop\vtysproje_son\vtysproje\vtysproje_frontend"
start cmd /k "npm run dev"

echo Her iki sunucu da baslatildi!