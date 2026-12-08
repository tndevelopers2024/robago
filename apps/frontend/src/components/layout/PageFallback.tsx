// What shows while the app or a page's code is still arriving.
import { Spinner } from "@/components/layout/Loader";

export default function PageFallback() {
    return (
        <div className="grid min-h-[60dvh] place-items-center">
            <Spinner />
        </div>
    );
}
