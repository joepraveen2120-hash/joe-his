import { useAuth } from '../../context/AuthContext';

/** Shows its content only to users who hold one of these permissions, e.g. <Can any={['ADT_EDIT']}>…</Can>. The server checks again. */
export default function Can({ any, children }) {
  const { hasPermission } = useAuth();
  return hasPermission(...any) ? children : null;
}
