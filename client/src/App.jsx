import { Routes, Route } from 'react-router-dom';

function Home() {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold text-slate-900">Shehar Bazaar</h1>
        <p className="mt-2 text-slate-600">Client scaffold is running.</p>
      </div>
    </main>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
    </Routes>
  );
}
