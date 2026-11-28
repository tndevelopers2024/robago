// What shows while a page's code is still arriving on the very first load. (Later page changes never show it: the router
// keeps the page you are on until the next one is ready.) The skeleton fades in only after a moment, so quick loads don't blink.
import { Skeleton } from "@/components/ui/skeleton";

export default function PageFallback() {
    return (
        <div className="space-y-4 p-8">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
    );
}
