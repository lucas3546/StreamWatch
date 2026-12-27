import { useState } from "react";
import { useUser } from "../contexts/UserContext";
import { login, type LoginRequest } from "../services/accountService";
import type { ProblemDetails } from "../components/types/ProblemDetails";
import FormContainer from "../components/forms/FormContainer";
import { FieldError } from "../components/errors/FieldError";
import { Link } from "react-router";

export default function LoginPage() {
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

    const email = formData.get("email") as string;
    const password = formData.get("password") as string;
    //const confirmpassword = formData.get("confirmpassword") as string;

    const data: LoginRequest = {
      email: email,
      password: password,
    };

    try {
      const response = await login(data);
      setJwt(response.token);
      window.location.href = "/";
    } catch (err) {
      const problem = err as ProblemDetails;
      if (problem.errors) {
        setFieldErrors(problem.errors);
        return;
      }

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
        <h2 className="mb-3 text-2xl text-center">Login</h2>

        <label className="w-full">Email:</label>
        <input
          type="email"
          name="email"
          placeholder="youremail@email.com"
          className="w-full bg-neutral-800 border border-neutral-700
                     rounded-xl px-4 py-2 focus:outline-none
                     focus:ring-2 focus:ring-accent/50 focus:border-accent"
        ></input>
        <FieldError errors={fieldErrors} name="email" />

        <label className="w-full">Password:</label>
        <input
          type="password"
          name="password"
          className="w-full bg-neutral-800 border border-neutral-700
                     rounded-xl px-4 py-2 focus:outline-none
                     focus:ring-2 focus:ring-accent/50 focus:border-accent"
        ></input>
        <FieldError errors={fieldErrors} name="password" />
        <p>
          You don't have any account? Go to{" "}
          <Link to="/register" className="text-blue-400 underline">
            register
          </Link>{" "}
          page.
        </p>
        {generalError && (
          <p className="text-red-600 text-center mb-2">{generalError}</p>
        )}

        {isLoading ? (
          <button className="primary-action mt-2 min-h-11 opacity-60">
            Loading
          </button>
        ) : (
          <button className="primary-action mt-2 min-h-11">
            Login
          </button>
        )}
      </form>
    </FormContainer>
  );
}
