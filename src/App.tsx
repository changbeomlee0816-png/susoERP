import { useEffect, useState } from 'react'
import { Loading, ToastProvider, useHashRoute } from './components/ui'
import { loadBakedConfig } from './lib/config'
import { AdminHome } from './pages/AdminHome'
import { PatientForm } from './pages/PatientForm'
import { Responses } from './pages/Responses'
import { Settings } from './pages/Settings'
import { SurveyEditor } from './pages/SurveyEditor'

function Router() {
  const [route, navigate] = useHashRoute()
  const parts = route.split('/').filter(Boolean)

  // #/s/<id> — 환자용 설문 작성
  if (parts[0] === 's' && parts[1]) return <PatientForm surveyId={parts[1]} />

  if (parts[0] === 'admin') {
    if (parts[1] === 'edit' && parts[2]) {
      return <SurveyEditor surveyId={parts[2]} navigate={navigate} />
    }
    if (parts[1] === 'responses' && parts[2]) {
      return <Responses surveyId={parts[2]} navigate={navigate} />
    }
    if (parts[1] === 'settings') return <Settings navigate={navigate} />
  }

  return <AdminHome navigate={navigate} />
}

export default function App() {
  const [ready, setReady] = useState(false)

  useEffect(() => {
    void loadBakedConfig().finally(() => setReady(true))
  }, [])

  if (!ready) {
    return (
      <div className="center-screen">
        <Loading text="" />
      </div>
    )
  }

  return (
    <ToastProvider>
      <Router />
    </ToastProvider>
  )
}
