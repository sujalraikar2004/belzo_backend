import React, { useEffect, useState } from 'react';

export default function App() {
  const [health, setHealth] = useState<any>(null);
  useEffect(() => { fetch('/health').then(response => response.json()).then(setHealth).catch(() => setHealth({ status: 'unavailable' })); }, []);
  return <main style={{ fontFamily: 'system-ui', maxWidth: 720, margin: '80px auto', padding: 24 }}>
    <h1>Belzo API</h1>
    <p>The backend service is running. Use the customer, restaurant, and admin applications for the product interfaces.</p>
    <p>Health: <strong>{health?.status || 'checking'}</strong></p>
    <p><a href="/api/v1/docs">Open API documentation</a></p>
  </main>;
}
