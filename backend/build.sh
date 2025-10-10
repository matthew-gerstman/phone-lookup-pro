#!/bin/bash
set -e

echo "🔨 Building Phone Lookup Pro Backend + Frontend"
echo ""

echo "🧹 Cleaning previous builds..."
rm -rf dist
rm -rf frontend-build
echo "✅ Clean complete"
echo ""

echo "📱 Building frontend..."
cd ../frontend
npm install --include=dev
npm run build
echo "✅ Frontend built"
echo ""

echo "🔧 Copying frontend build to backend..."
cd ../backend
mkdir -p frontend-build
cp -r ../frontend/dist/* frontend-build/
echo "✅ Frontend copied to backend/frontend-build"
ls -la frontend-build/ | head -10
echo ""

echo "🔧 Building backend TypeScript..."
npm install
npm run build
echo "✅ Backend compiled"
echo ""

echo "🔍 Verifying compiled server.js..."
grep -A2 "frontendPath =" dist/server.js || echo "⚠️  Could not verify frontendPath"
echo ""

echo "🎉 Build complete!"
