@echo off
title ALI SOFTWARE - Live Updater
cd /d "E:\ALI SOFTWAR"

> ".gitignore" echo ALI_ADMIN_GENERATOR.html
>> ".gitignore" echo *.bak
>> ".gitignore" echo .wrangler/
>> ".gitignore" echo node_modules/

if not exist ".git" (
  git init
  git config user.name "zaintareen50051-art"
  git config user.email "zaintareen50051@gmail.com"
  git branch -M main
  git remote add origin https://github.com/zaintareen50051-art/ali-software.git
)

if exist ".gitignore" git add ".gitignore"
if exist "index.html" git add "index.html"
if exist "worker.js" git add "worker.js"
if exist "wrangler.toml" git add "wrangler.toml"
if exist "update.bat" git add "update.bat"

git commit -m "Update Software & KV Worker" || echo No new changes to commit
git push -u origin main --force

echo.
echo ========================================================
echo  MUBARAK HO! GITHUB PUSH HO GAYA (CLOUDFLARE AUTO-DEPLOY KAREGA)
echo ========================================================
pause