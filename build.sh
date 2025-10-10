#!/bin/bash
set -e

echo "🔨 Building Phone Lookup Pro (Combined)"
echo ""

echo "📱 Building frontend..."
cd frontend
npm install --include=dev
npm run build
echo "✅ Frontend built"
echo ""

echo "🔧 Copying frontend build to backend..."
cd ..
rm -rf backend/frontend-build
cp -r frontend/dist backend/frontend-build
echo "✅ Frontend copied to backend/frontend-build"
echo ""

echo "🔧 Building backend..."
cd backend
npm install
npm run build
echo "✅ Backend built"
echo ""

echo "🎉 Combined build complete!"
echo "Backend will serve API + React frontend"
