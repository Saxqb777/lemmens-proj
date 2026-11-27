import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Shell } from './components/shell/Shell'
import Dashboard from './pages/Dashboard'
import NewRequest from './pages/NewRequest'
import Queue from './pages/Queue'
import Config from './pages/Config'
import Specs from './pages/Specs'
import TicketPage from './pages/TicketPage'
import Tickets from './pages/Tickets'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Navigate to="/request" replace />} />
          <Route path="request" element={<NewRequest />} />
          <Route path="tickets" element={<Tickets />} />
          <Route path="tickets/:id" element={<TicketPage />} />
          <Route path="queue" element={<Queue />} />
          <Route path="queue/:id" element={<Queue />} />
          <Route path="specs" element={<Specs />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="config" element={<Config />} />
          <Route path="setup" element={<Navigate to="/config" replace />} />
          <Route path="*" element={<Navigate to="/request" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
