import { NotFoundView } from "@/features/home";

/** A path that nothing declares, inside the shell: the menu and the top bar stay. */
export default function ShellNotFound() {
  return <NotFoundView standalone={false} />;
}
