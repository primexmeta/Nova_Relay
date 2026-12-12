import { OchraFlowStrip } from "@/components/ochra-flow-strip";
import { requireSection } from "@/lib/workspace";

export default async function InstagramLayout({ children }: { children: React.ReactNode }) {
  await requireSection("instagram");
  return (
    <>
      <OchraFlowStrip />
      {children}
    </>
  );
}
