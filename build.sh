#!/bin/bash
set -e

echo "🔨 Building Phone Lookup Pro (Combined)"
echo ""

echo "🧹 Cleaning previous builds..."
rm -rf frontend/dist
rm -rf backend/dist
rm -rf backend/frontend-build
echo "✅ Clean complete"
echo ""

echo "📱 Building frontend..."
cd frontend
npm install --include=dev
npm run build
echo "✅ Frontend built at frontend/dist"
echo ""

echo "🔧 Copying frontend build to backend..."
cd ..
mkdir -p backend/frontend-build
cp -r frontend/dist/* backend/frontend-build/
echo "✅ Frontend copied to backend/frontend-build"
ls -la backend/frontend-build/
echo ""

echo "🔧 Building backend TypeScript..."
cd backend
npm install
npm run build
echo "✅ Backend compiled"
echo ""

echo "🎉 Combined build complete!"
echo "📂 Frontend location: backend/frontend-build/"
echo "📂 Backend location: backend/dist/"
echo ""
echo "🔍 Verifying compiled server.js..."
grep -A2 "frontendPath =" dist/server.js || echo "⚠️  Could not verify frontendPath in compiled code"
