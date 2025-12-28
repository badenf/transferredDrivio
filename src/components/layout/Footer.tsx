import { Link } from 'react-router-dom';
import { Car, Facebook, Instagram, Twitter } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="container mx-auto px-4 py-12">
        <div className="grid gap-8 md:grid-cols-4">
          {/* Brand */}
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-2 font-heading text-xl font-bold text-primary">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Car className="h-5 w-5" />
              </div>
              <span>DriveMate</span>
            </Link>
            <p className="text-sm text-muted-foreground">
              Connecting learner drivers with qualified instructors. Start your driving journey today!
            </p>
          </div>

          {/* For Learners */}
          <div className="space-y-4">
            <h4 className="font-heading font-semibold">For Learners</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link to="/instructors" className="hover:text-foreground">
                  Find Instructors
                </Link>
              </li>
              <li>
                <Link to="/auth?mode=signup&role=learner" className="hover:text-foreground">
                  Sign Up as Learner
                </Link>
              </li>
              <li>
                <Link to="#" className="hover:text-foreground">
                  How It Works
                </Link>
              </li>
            </ul>
          </div>

          {/* For Instructors */}
          <div className="space-y-4">
            <h4 className="font-heading font-semibold">For Instructors</h4>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li>
                <Link to="/auth?mode=signup&role=instructor" className="hover:text-foreground">
                  Become an Instructor
                </Link>
              </li>
              <li>
                <Link to="/instructor-resources" className="hover:text-foreground">
                  Instructor Benefits
                </Link>
              </li>
              <li>
                <Link to="/instructor-resources" className="hover:text-foreground">
                  Resources
                </Link>
              </li>
            </ul>
          </div>

          {/* Social */}
          <div className="space-y-4">
            <h4 className="font-heading font-semibold">Connect With Us</h4>
            <div className="flex gap-4">
              <a href="#" className="text-muted-foreground hover:text-foreground">
                <Facebook className="h-5 w-5" />
              </a>
              <a href="#" className="text-muted-foreground hover:text-foreground">
                <Instagram className="h-5 w-5" />
              </a>
              <a href="#" className="text-muted-foreground hover:text-foreground">
                <Twitter className="h-5 w-5" />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 border-t border-border pt-6 text-center text-sm text-muted-foreground">
          <p>&copy; {new Date().getFullYear()} DriveMate. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
