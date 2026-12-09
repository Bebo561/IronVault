import { Navigate, Route, Routes } from 'react-router-dom'
import { ProtectedLayout } from './components/ProtectedLayout'
import { CoachOnly } from './components/CoachOnly'
import { BlockPage } from './pages/BlockPage'
import { ChooseRolePage } from './pages/ChooseRolePage'
import { DayPage } from './pages/DayPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { HomePage } from './pages/HomePage'
import { InvitePage } from './pages/InvitePage'
import { LifterPage } from './pages/LifterPage'
import { LoginPage } from './pages/LoginPage'
import { ProfilePage } from './pages/ProfilePage'
import { ProgressPage } from './pages/ProgressPage'
import { SignupPage } from './pages/SignupPage'
import { UserProfilePage } from './pages/UserProfilePage'
import { WeekPage } from './pages/WeekPage'

export default function App() {
  return (
    <Routes>
      {/* Anyone can see these */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      {/* A coach's invite link. Signed out or in; the page handles both. */}
      <Route path="/invite/:code" element={<InvitePage />} />

      {/* These need a signed-in user (ProtectedLayout checks) */}
      <Route element={<ProtectedLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/choose-role" element={<ChooseRolePage />} />
        <Route path="/profile" element={<ProfilePage />} />
        {/* Someone else's profile: your coach, or one of your lifters */}
        <Route path="/users/:uid" element={<UserProfilePage />} />
        {/* The lifter's own progress charts and best lifts */}
        <Route path="/progress" element={<ProgressPage />} />

        {/* The training log: block → week → day. The lifter and their coach
            both use these pages (the backend checks who can see what). */}
        <Route path="/blocks/:blockId" element={<BlockPage />} />
        <Route path="/blocks/:blockId/weeks/:week" element={<WeekPage />} />
        <Route path="/blocks/:blockId/weeks/:week/days/:day" element={<DayPage />} />

        {/* A coach's view of one of their lifters */}
        <Route element={<CoachOnly />}>
          <Route path="/trainees/:traineeId" element={<LifterPage />} />
          <Route path="/trainees/:traineeId/progress" element={<ProgressPage />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
