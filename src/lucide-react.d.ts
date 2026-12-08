declare module "lucide-react" {
  import type { ForwardRefExoticComponent, RefAttributes, SVGProps } from "react";

  export interface LucideProps extends SVGProps<SVGSVGElement> {
    size?: string | number;
    strokeWidth?: string | number;
    absoluteStrokeWidth?: boolean;
  }

  export const ArrowRight: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
  export const Check: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
  export const Menu: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
  export const Plane: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
  export const Search: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
  export const Ship: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
  export const TriangleAlert: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
  export const X: ForwardRefExoticComponent<LucideProps & RefAttributes<SVGSVGElement>>;
}
