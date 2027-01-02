import { DlProvider } from '@deadlock-api/ui-react'
import { Link, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout'
import Compare from './pages/Compare'
import HeroDetail from './pages/HeroDetail'
import Heroes from './pages/Heroes'
import Match from './pages/Match'
import Overview from './pages/Overview'
import Parties from './pages/Parties'
import Player from './pages/Player'
import Settings from './pages/Settings'
import './App.css'

function NotFound() {
  return (
    <div className="state">
      <p className="state-title">Seite nicht gefunden</p>
      <Link className="state-link" to="/">
        Zurück zur Übersicht
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <DlProvider language="english" tooltipTrigger="hover" tooltipPlacement="auto">
      <Layout>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/compare" element={<Compare />} />
          <Route path="/heroes" element={<Heroes />} />
          <Route path="/heroes/:heroId" element={<HeroDetail />} />
          <Route path="/parties" element={<Parties />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/players/:accountId" element={<Player />} />
          <Route path="/matches/:matchId" element={<Match />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Layout>
    </DlProvider>
  )
}
