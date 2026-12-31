import { Redirect } from 'expo-router';
import { useSession } from '../data/session';

export default function NotFound() {
  const { profile } = useSession();
  return <Redirect href={profile ? '/' : '/login'} />;
}
