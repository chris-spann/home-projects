// Header account menu: avatar → name/email, Account & password, Rooms, Sign out.
// Renders nothing when signed out (e.g. on /login).
import { getCurrentUser } from "@/lib/auth/session";
import UserMenuDropdown from "./UserMenuDropdown";

export default async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) return null;
  return <UserMenuDropdown name={user.name} email={user.email} />;
}
