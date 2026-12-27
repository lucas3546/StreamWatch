import * as React from "react";
import { useState } from "react";
import FormContainer from "../components/forms/FormContainer";
import { register, type RegisterRequest } from "../services/accountService";
import type { ProblemDetails } from "../components/types/ProblemDetails";
import { FieldError } from "../components/errors/FieldError";
import { useUser } from "../contexts/UserContext";
import { registerUserSchema } from "../components/schemas/registerUserSchema";
import { mapZodErrors } from "../utils/zodExtensions";

export default function RegisterPage() {
  const [fieldErrors, setFieldErrors] = useState<Record<
    string,
    string[]
  > | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const { setJwt } = useUser();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsLoading(true);
    setGeneralError(null);

    const formData = new FormData(e.currentTarget);

    const username = formData.get("username") as string;
    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    const confirmpassword = formData.get("confirmpassword") as string;

    if (password !== confirmpassword) {
      setGeneralError("The passwords entered do not match");
      setIsLoading(false);
      return;
    }

    const data: RegisterRequest = {
      username: username,
      email: email,
      password: password,
    };

    const result = registerUserSchema.safeParse({
      username,
      email,
      password,
    });

    if (!result.success) {
      console.log(result.error.issues);
      setFieldErrors(mapZodErrors(result.error));
      setIsLoading(false);
      return;
    }

    try {
      const response = await register(data);
      setJwt(response.token);
      window.location.href = "/";
    } catch (err) {
      const problem = err as ProblemDetails;
      console.log(problem.detail)

      if (problem.detail) {
        setGeneralError(problem.detail);
        return;
      }
    } finally {
      setIsLoading(false);
    }

    console.log("Formulario enviado");
  };

  return (
    <FormContainer compact>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 p-2 text-sm"
      >
        <h2 className="mb-3 text-2xl text-center">Register</h2>

        <label className="w-full">Username:</label>
        <input
          type="text"
          name="username"
          placeholder="E.g JohnDoe322"
          className="w-full bg-neutral-800 border border-neutral-700
                     rounded-xl px-4 py-2 focus:outline-none
                     focus:ring-2 focus:ring-accent/50 focus:border-accent"
        ></input>
        <FieldError errors={fieldErrors} name="username" />

        <label className="w-full">Email:</label>
        <input
          type="email"
          name="email"
          placeholder="example@email.com"
          className="w-full bg-neutral-800 border border-neutral-700
                     rounded-xl px-4 py-2 focus:outline-none
                     focus:ring-2 focus:ring-accent/50 focus:border-accent"
        ></input>
        <FieldError errors={fieldErrors} name="email" />

        <label className="w-full">Password:</label>
        <input
          type="password"
          name="password"
          placeholder="Enter your password"
          className="w-full bg-neutral-800 border border-neutral-700
                     rounded-xl px-4 py-2 focus:outline-none
                     focus:ring-2 focus:ring-accent/50 focus:border-accent"
        ></input>
        <FieldError errors={fieldErrors} name="password" />

        <label className="w-full">Confirm password:</label>
        <input
          type="password"
          name="confirmpassword"
          placeholder="Enter your password"
          className="w-full bg-neutral-800 border border-neutral-700
                     rounded-xl px-4 py-2 focus:outline-none
                     focus:ring-2 focus:ring-accent/50 focus:border-accent"
        ></input>

        <div className="flex items-start gap-2 mt-1">
          <input type="checkbox" name="terms" required className="mt-1" />
          <p className="text-sm leading-snug">
            I accept the terms and conditions and privacy policy of StreamWatch
          </p>
        </div>
        {generalError && (
          <p className="text-red-600 text-center mb-2">{generalError}</p>
        )}

        {isLoading ? (
          <button className="primary-action mt-2 min-h-11 opacity-60">
            Loading
          </button>
        ) : (
          <button className="primary-action mt-2 min-h-11">
            Sign Up
          </button>
        )}
      </form>
    </FormContainer>
  );
}
