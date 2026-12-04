import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedLayout } from './components/ProtectedLayout'
import { TraineeOnly } from './components/TraineeOnly'
import { BlockPage } from './pages/BlockPage'
import { ChooseRolePage } from './pages/ChooseRolePage'
import { DayPage } from './pages/DayPage'
import { HomePage } from './pages/HomePage'
import { LoginPage } from './pages/LoginPage'
import { ProfilePage } from './pages/ProfilePage'
import { SignupPage } from './pages/SignupPage'
import { WeekPage } from './pages/WeekPage'

export default function App() {
  return (
    <Routes>
      {/* Anyone can see these */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />

      {/* These need a signed-in user (ProtectedLayout checks) */}
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/choose-role" element={<ChooseRolePage />} />
        <Route path="/profile" element={<ProfilePage />} />

        {/* A trainee's training log: block → week → day */}
        <Route element={<TraineeOnly />}>
          <Route path="/blocks/:blockId" element={<BlockPage />} />
          <Route path="/blocks/:blockId/weeks/:week" element={<WeekPage />} />
          <Route path="/blocks/:blockId/weeks/:week/days/:day" element={<DayPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
