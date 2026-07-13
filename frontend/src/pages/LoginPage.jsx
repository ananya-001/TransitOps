import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, formatApiError } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { toast } from "sonner";
import { TrainFront, KeyRound } from "lucide-react";
import { api } from "@/lib/api";

export default function LoginPage() {
  const nav = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState("admin@transitops.com");
  const [password, setPassword] = useState("admin123");
  const [loading, setLoading] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetToken, setResetToken] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      await login(email, password);
      toast.success("Welcome back");
      nav("/");
    } catch (err) {
      toast.error(
        formatApiError(err?.response?.data?.detail) || err.message
      );
    } finally {
      setLoading(false);
    }
  };

  const onForgot = async (e) => {
    e.preventDefault();

    try {
      const { data } = await api.post("/auth/forgot-password", { email });

      if (data.reset_token) {
        setResetToken(data.reset_token);
        toast.success("Reset token generated (demo mode)");
      } else {
        toast.success("If email exists, a reset token has been generated");
      }
    } catch (err) {
      toast.error(formatApiError(err?.response?.data?.detail));
    }
  };

  return (
    <div className="min-h-screen h-screen grid lg:grid-cols-2 bg-background text-foreground overflow-hidden">

      {/* LEFT IMAGE SECTION */}
      <div className="hidden lg:block relative overflow-hidden h-screen">

        <img
          src="https://images.unsplash.com/photo-1670509295484-df0c2512fec4?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxNzV8MHwxfHNlYXJjaHwxfHxtb2Rlcm4lMjBzZW1pJTIwdHJ1Y2slMjBoaWdod2F5JTIwbmlnaHR8ZW58MHx8fHwxNzgzODMyNDIzfDA&ixlib=rb-4.1.0&q=85"
          alt="fleet"
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />

        <div className="relative z-10 h-full flex flex-col justify-end p-12">
          <div className="max-w-md">

            <div className="pill pill-info mb-4 w-fit">
              Enterprise Fleet Ops
            </div>

            <h2 className="text-4xl font-display font-bold tracking-tight leading-tight">
              Command your fleet with precision.
            </h2>

            <p className="mt-3 text-muted-foreground">
              Real-time trip lifecycle, driver safety, maintenance and
              financial analytics — engineered for logistics teams that
              don't accept downtime.
            </p>

          </div>
        </div>

      </div>


      {/* LOGIN SECTION */}
      <div className="flex items-center justify-center h-screen p-6 md:p-10 overflow-y-auto">

        <div className="w-full max-w-md">

          {/* LOGO */}
          <div className="flex items-center gap-2 mb-8">

            <div className="w-10 h-10 rounded-md bg-primary/20 border border-primary/40 flex items-center justify-center">
              <TrainFront className="w-5 h-5 text-primary" />
            </div>

            <div>
              <div className="font-display font-bold text-xl tracking-tight">
                TransitOps
              </div>

              <div className="text-[10px] uppercase tracking-widest text-muted-foreground">
                Fleet Command
              </div>
            </div>

          </div>


          <Card>

            <CardContent className="pt-6">

              {!forgotMode ? (

                <form
                  onSubmit={onSubmit}
                  className="space-y-4"
                >

                  <h1 className="text-2xl font-display font-semibold">
                    Sign in
                  </h1>

                  <p className="text-sm text-muted-foreground -mt-2">
                    Access your operations command center
                  </p>


                  <div>
                    <Label htmlFor="email">
                      Email
                    </Label>

                    <Input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(e)=>setEmail(e.target.value)}
                      required
                    />
                  </div>


                  <div>
                    <Label htmlFor="password">
                      Password
                    </Label>

                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e)=>setPassword(e.target.value)}
                      required
                    />
                  </div>


                  <Button
                    type="submit"
                    disabled={loading}
                    className="w-full"
                  >
                    {loading ? "Signing in..." : "Sign in"}
                  </Button>


                  <button
                    type="button"
                    onClick={()=>setForgotMode(true)}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Forgot password?
                  </button>


                </form>


              ) : (


                <form
                  onSubmit={onForgot}
                  className="space-y-4"
                >

                  <h1 className="text-2xl font-display font-semibold flex items-center gap-2">
                    <KeyRound className="w-5 h-5" />
                    Reset password
                  </h1>


                  <p className="text-sm text-muted-foreground -mt-2">
                    Enter your email to receive a reset token.
                  </p>


                  <div>

                    <Label htmlFor="email2">
                      Email
                    </Label>

                    <Input
                      id="email2"
                      type="email"
                      value={email}
                      onChange={(e)=>setEmail(e.target.value)}
                      required
                    />

                  </div>


                  {resetToken && (
                    <div className="text-xs p-3 rounded-md border border-border bg-muted/40 font-mono break-all">

                      <div className="text-muted-foreground mb-1">
                        Reset token:
                      </div>

                      {resetToken}

                    </div>
                  )}


                  <div className="flex gap-2">

                    <Button type="submit" className="flex-1">
                      Send
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={()=>setForgotMode(false)}
                    >
                      Back
                    </Button>

                  </div>


                </form>

              )}

            </CardContent>

          </Card>


          <div className="mt-6 text-xs text-muted-foreground space-y-1">

            <div className="font-semibold text-foreground">
              Demo accounts:
            </div>

            <div>
              manager@transitops.com / manager123 (Fleet Manager)
            </div>

            <div>
              dispatcher@transitops.com / dispatch123 (Dispatcher)
            </div>

            <div>
              safety@transitops.com / safety123 (Safety Officer)
            </div>

            <div>
              finance@transitops.com / finance123 (Financial Analyst)
            </div>

          </div>


        </div>

      </div>

    </div>
  );
}