import { AdminDashboard } from '../components/AdminDashboard';
import { DemoWorkspace } from './DemoWorkspace';

export const AdminDemoWorkspace = () => (
  <DemoWorkspace role="admin"><AdminDashboard /></DemoWorkspace>
);
