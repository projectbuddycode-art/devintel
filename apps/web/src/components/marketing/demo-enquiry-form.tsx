"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useState, type FormEvent } from "react";

export function DemoEnquiryForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [goal, setGoal] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setError(null);
    if (name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Enter your name and a valid work email.");
      return;
    }
    const payload = {
      name: name.trim(),
      email: email.trim(),
      company: company.trim(),
      role: role.trim(),
      goal: goal.trim(),
      createdAt: new Date().toISOString(),
    };
    window.localStorage.setItem("devintel-demo-enquiry", JSON.stringify(payload));
    setSaved(true);
  }

  return (
    <Card className="shadow-[0_24px_70px_-40px_rgba(15,35,75,0.45)]">
      <CardHeader>
        <CardTitle>Prepare a demo enquiry</CardTitle>
        <CardDescription>
          Save your details locally while a delivery backend is not configured.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {saved ? (
          <div className="rounded-lg border border-primary/20 bg-accent/40 p-4" data-testid="demo-enquiry-success">
            <p className="font-heading font-semibold text-[#0d1b33]">Enquiry prepared</p>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Your details are saved in this browser. No email or remote booking was sent.
            </p>
            <Button className="mt-4" variant="outline" type="button" onClick={() => setSaved(false)}>
              Edit details
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4" data-testid="demo-enquiry-form">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="demo-name">Name</Label>
                <Input id="demo-name" name="name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="demo-email">Work email</Label>
                <Input id="demo-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="demo-company">Company</Label>
                <Input id="demo-company" name="company" value={company} onChange={(event) => setCompany(event.target.value)} autoComplete="organization" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="demo-role">Role</Label>
                <Input id="demo-role" name="role" value={role} onChange={(event) => setRole(event.target.value)} autoComplete="organization-title" />
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="demo-goal">What would you like to improve?</Label>
              <Textarea id="demo-goal" name="goal" value={goal} onChange={(event) => setGoal(event.target.value)} placeholder="Requirements traceability, repository visibility, security reviews..." />
            </div>
            {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
            <Button type="submit" size="lg" className="w-full" data-testid="demo-enquiry-submit">Prepare demo enquiry</Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
