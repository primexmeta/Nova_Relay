import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  UserCircle,
  Star,
  CornerDownLeft,
  MoreVertical,
  Forward,
} from "lucide-react";

interface EmailPreviewProps {
  subject: string;
  body: string | null;
}

export function EmailPreview({ subject, body }: EmailPreviewProps) {
  const senderName = "Shivam";
  const fromAddress = "shivam@yourdomain.com";
  const receivedDate = new Date().toLocaleString("en-IN", {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="w-full">
      <Card className="overflow-hidden border-none shadow-none">
        {/* Subject */}
        <CardHeader className="px-6 py-4 border-b">
          <h1 className="text-xl font-semibold text-gray-900">{subject}</h1>
        </CardHeader>

        {/* Sender row */}
        <div className="px-6 py-4 flex items-start gap-3">
          <Avatar className="h-10 w-10">
            <AvatarImage
              src={`https://api.dicebear.com/8.x/initials/svg?seed=${senderName}`}
            />
            <AvatarFallback>
              <UserCircle />
            </AvatarFallback>
          </Avatar>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <div className="truncate text-sm">
                <span className="font-semibold text-gray-900">
                  {senderName}
                </span>{" "}
                <span className="text-gray-500">&lt;{fromAddress}&gt;</span>
              </div>
              <div className="flex items-center gap-1 text-gray-500">
                <span className="text-xs whitespace-nowrap">
                  {receivedDate}
                </span>
                <Button variant="ghost" size="icon" className="h-7 w-7">
                  <Star className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7">
                  <CornerDownLeft className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-7 w-7">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <div className="text-xs text-gray-500">to me</div>
          </div>
        </div>

        {/* Email body */}
        <CardContent className="px-6 pb-8 flex justify-center bg-gray-300">
          <div
            className="text-sm leading-relaxed text-gray-800"
            dangerouslySetInnerHTML={{
              __html: body || "<p>No content provided.</p>",
            }}
          />
        </CardContent>

        {/* Reply/Forward */}
        <CardFooter className="px-6 pb-6 pl-16 flex gap-2">
          <Button variant="outline" className="text-sm">
            <CornerDownLeft className="mr-2 h-4 w-4" /> Reply
          </Button>
          <Button variant="outline" className="text-sm">
            <Forward className="mr-2 h-4 w-4" /> Forward
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
