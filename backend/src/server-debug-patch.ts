// Add this middleware AFTER session is configured to log every request

app.use((req: any, res: any, next: any) => {
  console.log('🔍 === REQUEST DEBUG ===');
  console.log('📍 Path:', req.path);
  console.log('🍪 Cookies:', req.headers.cookie);
  console.log('🆔 Session ID:', req.sessionID);
  console.log('📦 Session data:', JSON.stringify(req.session));
  console.log('👤 User in session:', req.user);
  console.log('🔒 isAuthenticated:', req.isAuthenticated());
  console.log('🔍 === END DEBUG ===');
  next();
});
