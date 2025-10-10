#!/bin/bash
set -e

echo "🔨 Building Phone Lookup Pro (Combined)"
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
npx tsc
echo "✅ Backend compiled"
echo ""

echo "🎉 Combined build complete!"
echo "📂 Frontend location: backend/frontend-build/"
echo "📂 Backend location: backend/dist/"
