import { Badge } from "@/components/ui/badge";
import {
  capabilityBadgeLabel,
  getCapability,
  type CapabilityId,
} from "@/lib/capabilities";

export function CapabilityBadge({ capability }: { capability: CapabilityId }) {
  const item = getCapability(capability);
  return (
    <Badge variant={item.state === "live" ? "secondary" : "outline"}>
      {capabilityBadgeLabel(item)}
    </Badge>
  );
}
